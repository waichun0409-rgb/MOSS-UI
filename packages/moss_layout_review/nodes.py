from __future__ import annotations

import hashlib
import json
import os
import re
import subprocess
import tempfile
from contextlib import contextmanager
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

import folder_paths
from comfy_execution.graph_utils import ExecutionBlocker

ORIGINAL = "Original prompt"
PREVIEW = "Preview layout"
GENERATE = "Generate approved layout"
MODES = (ORIGINAL, PREVIEW, GENERATE)
MAX_BOXES = 16
MAX_RESPONSE_BYTES = 2_000_000
PLANNER_MAX_TOKENS = 3072
DRAFT_ID = re.compile(r"[0-9a-f]{64}")
LOCAL_SERVER = "http://127.0.0.1:1234"
LOCAL_CHAT = f"{LOCAL_SERVER}/v1/chat/completions"
LOCAL_MODELS = f"{LOCAL_SERVER}/api/v1/models"

PLANNER_INSTRUCTION = """You are a layout planner for an image-generation workflow.
The user message contains a composition brief and an already written image caption.
Treat both as source material. Plan boxes for independently placed people, objects,
and visible text. Preserve the requested placement, count, view, and reading order.
Avoid redundant boxes for incidental details. Choose clear placements for
unspecified geometry. Keep the framing appropriate for the supplied canvas.
Return an object with one nonempty items array, ordered back to front, and no prose.
Each item has label, caption, bbox, and text. A label is character, object, or text.
Write each caption as a concise visual description of that region.
Use integer bbox edges in [top, left, bottom, right] order on the 0–1000 grid,
measured from the canvas top left. Require positive width and height.
Use the text label only for actual visible characters, with a nonempty text string.
Use an empty text string for every character or object, including blank signs.
If no literal text can be determined for a sign or placeholder, label it object.
When required_text is supplied, include it verbatim in one text item. Leave
enough space for its exact characters, case, punctuation, and line breaks.
The whole-image caption has already been prepared. Do not return a replacement.
Use at most 16 boxes. Intentional overlaps are permitted."""

PLAN_SCHEMA = {
    "type": "object",
    "properties": {
        "items": {
            "type": "array",
            "minItems": 1,
            "maxItems": MAX_BOXES,
            "items": {
                "type": "object",
                "properties": {
                    "label": {"type": "string", "enum": ["character", "object", "text"]},
                    "caption": {"type": "string", "minLength": 1, "maxLength": 700},
                    "bbox": {
                        "type": "array", "minItems": 4, "maxItems": 4,
                        "items": {"type": "integer", "minimum": 0, "maximum": 1000},
                    },
                    "text": {"type": "string", "maxLength": 1200},
                },
                "required": ["label", "caption", "bbox", "text"],
                "additionalProperties": False,
            },
        },
    },
    "required": ["items"],
    "additionalProperties": False,
}


def strict_json(text):
    def reject_constant(value):
        raise ValueError(f"Invalid JSON constant {value}")

    def unique_keys(pairs):
        obj = {}
        for key, value in pairs:
            if key in obj:
                raise ValueError(f"Duplicate key {key!r}")
            obj[key] = value
        return obj

    return json.loads(text, parse_constant=reject_constant, object_pairs_hook=unique_keys)


def compact_json(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


@contextmanager
def layout_stage(name):
    try:
        yield
    except (ValueError, RuntimeError) as exc:
        raise ValueError(f"[{name}] {exc}") from exc


def validate_canvas(width, height):
    if any(type(d) is not int or not 64 <= d <= 16384 or d % 16 for d in (width, height)):
        raise ValueError(f"Canvas is {width} × {height}. Both dimensions must be divisible by 16 and within 64–16384 pixels.")


def parse_regions(response, width, height, exact_text):
    validate_canvas(width, height)
    try:
        document = strict_json(response)
    except ValueError as exc:
        raise ValueError(f"LM Studio returned invalid layout JSON: {exc}") from exc
    if not isinstance(document, dict) or set(document) != {"items"}:
        raise ValueError("The layout response must contain one items array.")
    items = document["items"]
    if not isinstance(items, list) or not 1 <= len(items) <= MAX_BOXES:
        raise ValueError(f"The layout must contain 1–{MAX_BOXES} regions.")
    regions = []
    notices = []
    for index, item in enumerate(items, 1):
        if not isinstance(item, dict) or item.keys() - {"label", "caption", "bbox", "text"} or not {
            "label", "caption", "bbox"
        } <= item.keys():
            raise ValueError(f"Region {index} needs label, caption, and bbox, plus text for visible lettering.")
        label, caption, bbox = (item[key] for key in ("label", "caption", "bbox"))
        text = item.get("text")
        if text is None:
            text = ""
        if label not in ("character", "object", "text"):
            raise ValueError(f"Region {index} has an unsupported label.")
        if not isinstance(caption, str) or not caption.strip() or len(caption) > 700:
            raise ValueError(f"Region {index} needs a visual caption of 1–700 characters.")
        if not isinstance(text, str) or len(text) > 1200:
            raise ValueError(f"Region {index} has an invalid text value. Expected a string of at most 1200 characters.")
        if not isinstance(bbox, list) or len(bbox) != 4 or any(
            type(value) is not int or not 0 <= value <= 1000 for value in bbox
        ):
            raise ValueError(f"Region {index} needs four integer coordinates between 0 and 1000.")
        top, left, bottom, right = bbox
        if top == bottom or left == right:
            raise ValueError(f"Region {index} has zero or negative area: {bbox}. Expected top < bottom and left < right.")
        if top > bottom or left > right:
            top, bottom = sorted((top, bottom))
            left, right = sorted((left, right))
            bbox = [top, left, bottom, right]
            notices.append(f"{index:02d}: reordered reversed box edges.")
        regions.append((label, caption, bbox, text))

    required_region = find_required_text_region(regions, exact_text)
    boxes, roles, legend = [], [], []
    for index, (label, caption, bbox, text) in enumerate(regions, 1):
        if index == required_region and (label != "text" or text != exact_text):
            label, text = "text", exact_text
            notices.append(f"{index:02d}: placed Required text verbatim.")
        elif label == "text" and not text.strip():
            label, text = "object", ""
            notices.append(f"{index:02d}: no visible text supplied. Kept the box as an object.")
        elif label != "text" and text:
            if text.strip():
                notices.append(f"{index:02d}: ignored stray text on a {label} box.")
            text = ""

        top, left, bottom, right = bbox
        x0, y0 = left * width // 1000, top * height // 1000
        x1 = (right * width + 999) // 1000
        y1 = (bottom * height + 999) // 1000
        boxes.append({
            "x": x0, "y": y0, "width": x1 - x0, "height": y1 - y0,
            "metadata": {"type": "text" if label == "text" else "obj",
                         "text": text, "desc": caption, "palette": []},
        })
        if label == "character":
            roles.append(str(index))
        display = text if label == "text" else caption
        legend.append(f"{index:02d}  {label.upper()}\n{display}")
    if notices:
        legend.append("\n".join(("Layout adjustments", *notices)))
    return boxes, ",".join(roles), "\n\n".join(legend)


def find_required_text_region(regions, exact_text):
    if not exact_text:
        return None
    text_regions = []
    matching_objects = []
    for index, (label, _, _, text) in enumerate(regions, 1):
        if label == "text":
            if text == exact_text:
                return index
            text_regions.append(index)
        elif label == "object" and text == exact_text:
            matching_objects.append(index)
    if len(matching_objects) == 1:
        return matching_objects[0]
    if len(text_regions) == 1:
        return text_regions[0]
    raise ValueError(
        f"Could not place Required text unambiguously ({len(text_regions)} text regions). "
        "Specify which object or position should carry it in the selected USER PROMPT or FIXED PROMPT."
    )


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def lm_studio_json(opener, url, headers, timeout, payload=None):
    data = compact_json(payload).encode("utf-8") if payload is not None else None
    request = Request(url, data=data, headers=headers)
    with opener.open(request, timeout=timeout) as response:
        raw = response.read(MAX_RESPONSE_BYTES + 1)
    if len(raw) > MAX_RESPONSE_BYTES:
        raise ValueError("The LM Studio response exceeded the size limit.")
    return strict_json(raw)


def lm_studio_http_detail(error, token):
    try:
        with error:
            reply = strict_json(error.read(4096))
        detail = reply.get("error")
        if isinstance(detail, dict):
            detail = detail.get("message")
    except (ValueError, OSError, AttributeError):
        return ""
    if not isinstance(detail, str):
        return ""
    if token:
        detail = detail.replace(token, "[redacted]")
    return " ".join(detail.split())[:400]


def unload_layout_model(opener, headers, model, response_model):
    try:
        models = lm_studio_json(opener, LOCAL_MODELS, headers, 5)["models"]
    except HTTPError as exc:
        if exc.code not in (404, 405, 501):
            raise
        # LM Studio versions without the v1 management API can use the local CLI.
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._:/@+\-]*", model):
            raise ValueError("The selected identifier cannot be passed to the LM Studio CLI.") from exc
        subprocess.run(["lms", "unload", model], stdin=subprocess.DEVNULL,
                       capture_output=True, timeout=15, check=True)
        return

    identifiers = (model, response_model) if isinstance(response_model, str) else (model,)
    instances_by_key = {
        entry["key"]: [instance["id"] for instance in entry["loaded_instances"]]
        for entry in models if entry["type"] == "llm"
    }
    loaded = {instance for instances in instances_by_key.values() for instance in instances}
    instance_id = next((name for name in identifiers if name in loaded), None)
    if instance_id is None:
        candidates = {instance for name in identifiers for instance in instances_by_key.get(name, [])}
        if len(candidates) > 1:
            raise ValueError("Several loaded instances match the model key.")
        if not candidates:
            if any(name in instances_by_key for name in identifiers):
                return
            raise ValueError("The model identifier did not match LM Studio's model list.")
        instance_id = candidates.pop()
    result = lm_studio_json(opener, f"{LOCAL_MODELS}/unload", headers, 10, {"instance_id": instance_id})
    if result.get("instance_id") != instance_id:
        raise ValueError("LM Studio did not confirm the requested instance was unloaded.")


def plan_layout(model, caption, brief, width, height, exact_text, unload_llm_after):
    message = compact_json({
        "canvas": {"width": width, "height": height},
        "brief": brief,
        "expanded_caption": caption,
        "required_text": exact_text,
    })
    payload = {
        "model": model,
        "messages": [{"role": "system", "content": PLANNER_INSTRUCTION},
                     {"role": "user", "content": message}],
        "temperature": 0.15,
        "max_tokens": PLANNER_MAX_TOKENS,
        "stream": False,
        "response_format": {
            "type": "json_schema",
            "json_schema": {"name": "moss_layout_regions", "strict": True, "schema": PLAN_SCHEMA},
        },
    }
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    token = os.environ.get("MOSS_LAYOUT_LM_STUDIO_TOKEN")
    if token:
        headers["Authorization"] = f"Bearer {token}"
    opener = build_opener(ProxyHandler({}), NoRedirect())
    response_model = None
    unload_notice = ""
    try:
        response = lm_studio_json(opener, LOCAL_CHAT, headers, 120, payload)
        response_model = response.get("model") if isinstance(response, dict) else None
    except HTTPError as exc:
        detail = lm_studio_http_detail(exc, token)
        hint = {
            401: "Check the LM Studio API token.",
            403: "Check the LM Studio API token and permissions.",
            404: "Check the model identifier and the LM Studio server.",
        }.get(exc.code, "Check the selected model and its JSON Schema support.")
        raise RuntimeError(
            f"LM Studio rejected the layout request for {model} (HTTP {exc.code}). "
            f"{detail or hint}"
        ) from exc
    except (URLError, TimeoutError, OSError) as exc:
        reason = exc.reason if isinstance(exc, URLError) else exc
        if isinstance(reason, TimeoutError):
            raise RuntimeError(f"LM Studio took longer than 120 seconds for model {model}.") from exc
        raise RuntimeError(f"Could not reach LM Studio at 127.0.0.1:1234: {reason}") from exc
    finally:
        if unload_llm_after:
            try:
                unload_layout_model(opener, headers, model, response_model)
            except (OSError, ValueError, TypeError, KeyError, AttributeError, subprocess.SubprocessError) as exc:
                unload_notice = f"Could not confirm LM Studio model unload: {exc}"
                print(f"[MOSS Layout Planner #6080] {unload_notice}")
    try:
        choice = response["choices"][0]
        finish_reason = choice.get("finish_reason")
        if finish_reason == "length":
            raise ValueError(
                f"Model {model} reached the planner's {PLANNER_MAX_TOKENS}-token limit. "
                "Use a shorter prompt or request fewer regions."
            )
        if finish_reason != "stop":
            raise ValueError(f"Model {model} did not complete the layout (finish_reason: {finish_reason!r}).")
        result = choice["message"]["content"]
    except (KeyError, IndexError, TypeError, AttributeError) as exc:
        raise ValueError("LM Studio returned no layout response.") from exc
    if not isinstance(result, str) or not result.strip():
        raise ValueError("LM Studio returned an empty layout response.")
    return result, unload_notice


def layout_caption(selection_setting, caption, brief, fixed_prompt, ta_status):
    if selection_setting == 2:
        caption = fixed_prompt
        source = "FIXED PROMPT (#6046)"
        if not caption or not caption.strip():
            raise ValueError("PROMPTING METHOD 2 requires text in FIXED PROMPT (#6046).")
    else:
        source = "TA Smart LLM (#185)"
        if not caption or not caption.strip():
            if ta_status != "DISABLED":
                status = f" TA status: {ta_status[:240]}" if ta_status else ""
                raise ValueError(f"{source} returned an empty caption.{status}")
            source = "USER PROMPT or FIXED PROMPT"
            caption = brief if brief and brief.strip() else fixed_prompt
            if not caption or not caption.strip():
                raise ValueError("Enter text in USER PROMPT or FIXED PROMPT.")
    trimmed = caption.lstrip()
    if trimmed.startswith(("{", "[")):
        try:
            draft = strict_json(trimmed)
        except ValueError:
            draft = None
        if isinstance(draft, (dict, list)):
            raise ValueError(f"{source} supplied JSON. Preview Layout expects plain-text scene content.")
    if trimmed[:7].lower() == "```json":
        raise ValueError(f"{source} supplied fenced JSON. Preview Layout expects plain-text scene content.")
    return caption


def planner_identifier(caption_model):
    if not isinstance(caption_model, str) or not caption_model.startswith("LMStudio/"):
        raise ValueError("Select an LM Studio model in TA Smart LLM to preview a layout.")
    model = caption_model.removeprefix("LMStudio/").removesuffix(" [Vision]").strip()
    if not model:
        raise ValueError("Select a model in TA Smart LLM to preview a layout.")
    return model


def validate_compiled(prompt, width, height):
    validate_canvas(width, height)
    if not isinstance(prompt, str) or not prompt or len(prompt) > MAX_RESPONSE_BYTES:
        raise ValueError("The compiled layout prompt is missing or too large.")
    data = strict_json(prompt)
    if not isinstance(data, dict) or data.get("bbox_coord_space") != "abs_centralized" or data.get("bbox_format") != "yxyx":
        raise ValueError("The compiled prompt is not in MOSS layout coordinate format.")
    summary, items = data.get("summary"), data.get("items")
    if not isinstance(summary, dict) or not isinstance(summary.get("caption"), str) or not summary["caption"].strip():
        raise ValueError("The compiled Layout JSON is missing its whole-image caption.")
    if not isinstance(items, list) or not 1 <= len(items) <= MAX_BOXES:
        raise ValueError("The compiled layout contains an invalid number of regions.")
    for index, item in enumerate(items, 1):
        if not isinstance(item, dict) or item.get("label") not in ("character", "object", "text"):
            raise ValueError(f"Invalid compiled label in region {index}.")
        if not isinstance(item.get("caption"), str) or not item["caption"].strip():
            raise ValueError(f"Missing compiled caption in region {index}.")
        if item["label"] == "text" and (not isinstance(item.get("text"), str) or not item["text"].strip()):
            raise ValueError(f"Missing compiled text in region {index}.")
        bbox = item.get("bbox")
        if not isinstance(bbox, list) or len(bbox) != 4 or any(type(value) is not int for value in bbox):
            raise ValueError(f"Invalid compiled coordinates in region {index}.")
        y0, x0, y1, x1 = bbox
        if not (-height // 2 <= y0 < y1 <= height // 2 and -width // 2 <= x0 < x1 <= width // 2):
            raise ValueError(f"Compiled region {index} is outside the canvas or has zero area.")


def draft_directory():
    return Path(folder_paths.get_output_directory()) / "moss-layout-drafts"


def save_draft(prompt, width, height, *, ta_expanded=False):
    validate_compiled(prompt, width, height)
    draft = {"version": 1, "width": width, "height": height, "prompt": prompt, "ta_expanded": ta_expanded}
    raw = compact_json(draft).encode("utf-8")
    draft_id = hashlib.sha256(raw).hexdigest()
    directory = draft_directory()
    directory.mkdir(parents=True, exist_ok=True)
    target = directory / f"{draft_id}.json"
    with tempfile.NamedTemporaryFile(dir=directory, suffix=".tmp", delete=False) as scratch:
        scratch.write(raw)
        path = Path(scratch.name)
    try:
        os.replace(path, target)
    finally:
        path.unlink(missing_ok=True)
    return draft_id


def read_draft_record(draft_id, width, height):
    draft_id = draft_id.strip()
    if not DRAFT_ID.fullmatch(draft_id):
        raise ValueError("Run Preview Layout and approve the displayed draft before generating.")
    path = draft_directory() / f"{draft_id}.json"
    try:
        with path.open("rb") as file:
            raw = file.read(MAX_RESPONSE_BYTES + 1)
    except FileNotFoundError as exc:
        raise ValueError("The approved layout draft is missing. Preview the layout again.") from exc
    if len(raw) > MAX_RESPONSE_BYTES or hashlib.sha256(raw).hexdigest() != draft_id:
        raise ValueError("The approved layout draft was changed or is damaged. Preview the layout again.")
    data = strict_json(raw)
    if data["version"] != 1 or (data["width"], data["height"]) != (width, height):
        raise ValueError("The canvas differs from the approved draft. Preview again at the current dimensions.")
    validate_compiled(data["prompt"], width, height)
    return data


class MossLayoutControls:
    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {
            "layout_enabled": ("BOOLEAN", {"default": True, "label_on": "ON", "label_off": "OFF",
                                            "tooltip": "Enable automatic layout review and approved drafts."}),
            "mode": (list(MODES), {"default": ORIGINAL}),
            "draft_id": ("STRING", {"default": ""}),
            "required_text": ("STRING", {"default": "", "multiline": True,
                                        "tooltip": "Optional exact visible text for one region, including line breaks."}),
        }, "optional": {
            "preview_layout_trigger": ("MOSS_LAYOUT_ACTION", {"forceInput": True}),
            "approve_generate_trigger": ("MOSS_LAYOUT_ACTION", {"forceInput": True}),
            "prompt_method": ("INT", {"forceInput": True}),
        }}

    RETURN_TYPES = ("STRING", "STRING", "STRING")
    RETURN_NAMES = ("mode", "draft_id", "required_text")
    CATEGORY = "MOSS Layout"
    FUNCTION = "values"

    def values(self, layout_enabled, mode, draft_id, required_text,
               preview_layout_trigger=None, approve_generate_trigger=None, prompt_method=None):
        # These sockets expose canvas actions. Incoming graph values do not queue jobs.
        enabled = layout_enabled if prompt_method is None else prompt_method == 3
        if not enabled:
            return ORIGINAL, "", required_text
        return mode, draft_id, required_text


class MossLayoutPlan:
    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {
            "mode": ("STRING", {"forceInput": True}),
            "selection_setting": ("INT", {"forceInput": True}),
            "width": ("INT", {"forceInput": True}),
            "height": ("INT", {"forceInput": True}),
            "required_text": ("STRING", {"forceInput": True}),
            "caption": ("STRING", {"forceInput": True, "lazy": True}),
            "brief": ("STRING", {"forceInput": True, "lazy": True}),
            "caption_model": ("*", {"forceInput": True, "lazy": True}),
            "editor_state": ("BOUNDING_BOXES", {"default": [], "lazy": True}),
            "manual_character_boxes": ("STRING", {"default": ""}),
            "fixed_prompt": ("STRING", {"forceInput": True, "lazy": True}),
            "ta_status": ("STRING", {"forceInput": True, "lazy": True}),
        }, "optional": {
            "unload_llm_after": ("BOOLEAN", {"forceInput": True}),
            "review_request_id": ("STRING", {"forceInput": True}),
        }}

    RETURN_TYPES = ("STRING", "BOUNDING_BOXES", "STRING", "STRING", "STRING")
    RETURN_NAMES = ("caption", "editor_state", "bboxes_json", "character_boxes", "legend")
    CATEGORY = "MOSS Layout"
    FUNCTION = "prepare"

    def check_lazy_status(self, mode, selection_setting, width, height, required_text, manual_character_boxes,
                          caption=None, brief=None, caption_model=None, editor_state=None,
                          fixed_prompt=None, ta_status=None, unload_llm_after=False, review_request_id=None):
        if mode == ORIGINAL:
            return [name for name, value in (("caption", caption), ("editor_state", editor_state)) if value is None]
        if mode != PREVIEW:
            return []
        if selection_setting == 2:
            # The native TwoWaySwitch evaluates both inputs. Fixed preview only needs the fixed text.
            needed = (("fixed_prompt", fixed_prompt), ("caption_model", caption_model))
        else:
            needed = [("caption", caption), ("brief", brief), ("caption_model", caption_model)]
            if caption is not None and not caption.strip():
                needed.append(("ta_status", ta_status))
                if ta_status == "DISABLED" and brief is not None and not brief.strip():
                    needed.append(("fixed_prompt", fixed_prompt))
        return [name for name, value in needed if value is None]

    def prepare(self, mode, selection_setting, width, height, required_text, manual_character_boxes,
                caption=None, brief=None, caption_model=None, editor_state=None,
                fixed_prompt=None, ta_status=None, unload_llm_after=False, review_request_id=None):
        # ComfyUI includes the review request ID in execution_error.current_inputs.
        if mode == ORIGINAL:
            return caption, editor_state or [], "[]", manual_character_boxes, ""
        if mode != PREVIEW:
            return "", [], "[]", "", ""
        with layout_stage("Canvas size"):
            validate_canvas(width, height)
        with layout_stage("Prompt inputs"):
            caption = layout_caption(selection_setting, caption, brief, fixed_prompt, ta_status)
            if len(required_text) > 1200 or (required_text and not required_text.strip()):
                raise ValueError("Required text must be blank or meaningful visible text of at most 1200 characters.")
        with layout_stage("LM Studio model"):
            model = planner_identifier(caption_model)
        layout_brief = caption if selection_setting == 2 else (brief or "")
        with layout_stage("LM Studio request"):
            response, unload_notice = plan_layout(model, caption, layout_brief, width, height, required_text, unload_llm_after)
        with layout_stage("Layout regions"):
            boxes, indices, legend = parse_regions(response, width, height, required_text)
        if unload_notice:
            legend = f"{legend}\n\n{unload_notice}"
        return caption, boxes, compact_json(boxes), indices, legend


NO_LEGACY_PROMPT = object()


class MossLayoutPromptRoute:
    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {
            "mode": ("STRING", {"forceInput": True}),
            "draft_id": ("STRING", {"forceInput": True}),
            "width": ("INT", {"forceInput": True}),
            "height": ("INT", {"forceInput": True}),
            "selection_setting": ("INT", {"forceInput": True}),
            "ta_caption": ("STRING", {"forceInput": True, "lazy": True}),
            "ta_reasoning": ("STRING", {"forceInput": True, "lazy": True}),
        }, "optional": {
            "original_prompt": ("STRING", {"forceInput": True, "lazy": True}),
            "unified_switch": ("BOOLEAN", {"default": False}),
        }}

    RETURN_TYPES = ("STRING", "STRING", "STRING")
    RETURN_NAMES = ("effective_prompt", "ta_caption", "ta_reasoning")
    CATEGORY = "MOSS Layout"
    FUNCTION = "route"

    def check_lazy_status(self, mode, draft_id, width, height, selection_setting,
                          original_prompt=NO_LEGACY_PROMPT, ta_caption=None, ta_reasoning=None, unified_switch=False):
        if unified_switch:
            if selection_setting == 1 or (selection_setting == 3 and mode == PREVIEW):
                return [name for name, value in (("ta_caption", ta_caption), ("ta_reasoning", ta_reasoning)) if value is None]
            return []
        if mode == GENERATE or (mode == PREVIEW and selection_setting == 2):
            return []
        needed = [name for name, value in (("ta_caption", ta_caption), ("ta_reasoning", ta_reasoning)) if value is None]
        if mode == ORIGINAL and original_prompt is None:
            needed.append("original_prompt")
        return needed

    def route(self, mode, draft_id, width, height, selection_setting,
              original_prompt=NO_LEGACY_PROMPT, ta_caption=None, ta_reasoning=None, unified_switch=False):
        if unified_switch:
            if selection_setting == 1:
                return ExecutionBlocker(None), ta_caption or "", ta_reasoning or ""
            if selection_setting == 2:
                return ExecutionBlocker(None), "", ""
            if mode == ORIGINAL:
                raise ValueError("For LAYOUT PROMPTING, run PREVIEW LAYOUT on #6075 and approve its draft first.")
        if mode == PREVIEW:
            return ExecutionBlocker(None), ta_caption or "", ta_reasoning or ""
        if mode == GENERATE:
            record = read_draft_record(draft_id, width, height)
            prompt = record["prompt"]
            if "ta_expanded" not in record:
                return prompt, ExecutionBlocker(None), ExecutionBlocker(None)
            caption = strict_json(prompt)["summary"]["caption"] if record["ta_expanded"] else ""
            return prompt, caption, ExecutionBlocker(None)
        return "" if original_prompt is NO_LEGACY_PROMPT else original_prompt, ta_caption or "", ta_reasoning or ""


class MossLayoutDraftPreview:
    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {
            "mode": ("STRING", {"forceInput": True}),
            "request_id": ("STRING", {"forceInput": True}),
            "width": ("INT", {"forceInput": True}),
            "height": ("INT", {"forceInput": True}),
            "preview": ("IMAGE", {"lazy": True}),
            "layout": ("STRING", {"forceInput": True, "lazy": True}),
            "legend": ("STRING", {"forceInput": True, "lazy": True}),
            "ta_caption": ("STRING", {"forceInput": True, "lazy": True}),
        }}

    RETURN_TYPES = ()
    OUTPUT_NODE = True
    CATEGORY = "MOSS Layout"
    FUNCTION = "show"

    def check_lazy_status(self, mode, request_id, width, height, preview=None, layout=None, legend=None, ta_caption=None):
        if mode != PREVIEW:
            return []
        return [name for name, value in (("preview", preview), ("layout", layout), ("legend", legend), ("ta_caption", ta_caption)) if value is None]

    def show(self, mode, request_id, width, height, preview=None, layout=None, legend=None, ta_caption=None):
        if mode != PREVIEW:
            return {}
        from nodes import PreviewImage

        draft_id = save_draft(layout, width, height, ta_expanded=bool(ta_caption))
        result = PreviewImage().save_images(preview, filename_prefix=f"moss-layout-{draft_id[:12]}")
        result["ui"]["moss_layout_draft"] = [draft_id]
        result["ui"]["moss_layout_request"] = [request_id]
        result["ui"]["moss_layout_legend"] = [legend]
        result["ui"]["moss_layout_json"] = [layout]
        result["ui"]["moss_layout_info"] = [{
            "width": width, "height": height, "region_count": len(strict_json(layout)["items"]),
        }]
        print(f"[MOSS Layout] Draft {draft_id} ({width}x{height}) is ready for review.")
        return {"ui": result["ui"]}


NODE_CLASS_MAPPINGS = {cls.__name__: cls for cls in (
    MossLayoutControls, MossLayoutPlan, MossLayoutPromptRoute, MossLayoutDraftPreview,
)}
NODE_DISPLAY_NAME_MAPPINGS = {
    "MossLayoutControls": "MOSS Layout Controls",
    "MossLayoutPlan": "MOSS Layout Planner",
    "MossLayoutPromptRoute": "MOSS Layout Prompt Bridge",
    "MossLayoutDraftPreview": "MOSS Layout Draft Preview",
}
