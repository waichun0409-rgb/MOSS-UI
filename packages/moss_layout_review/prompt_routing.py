"""Limit MOSS-specific queue dependencies to the selected prompting route."""

from nodes import NODE_CLASS_MAPPINGS


SWITCH_INPUTS = {
    "ImpactSwitch": ("select", ("input1", "input2", "input3")),
    "ThreeWaySwitch": ("selection_setting", ("input_1", "input_2", "input_3")),
}


def inputs_of(prompt, link, node_type, port):
    if isinstance(link, list) and len(link) == 2 and link[1] == port:
        entry = prompt.get(str(link[0]), {})
        if entry.get("class_type") == node_type:
            return entry.get("inputs", {})
    return None


def route_contexts(prompt):
    for node in prompt.values():
        signature = SWITCH_INPUTS.get(node.get("class_type"))
        if signature is None:
            continue
        selector, slots = signature
        switch = node.get("inputs", {})
        method = switch.get(selector)
        if type(method) is not int or method not in (1, 2, 3):
            continue
        bridge_link = switch.get(slots[2])
        bridge = inputs_of(prompt, bridge_link, "MossLayoutPromptRoute", 0)
        if bridge is None:
            continue
        controls_link = bridge.get("mode")
        if inputs_of(prompt, controls_link, "MossLayoutControls", 0) is not None:
            yield switch, slots, method, bridge, str(bridge_link[0]), controls_link


def bypass_prompt_displays(prompt, bridge, bridge_id, method):
    sources = (bridge.get("ta_caption", ""), bridge.get("ta_reasoning", ""))
    empty_text_id = None
    for node in prompt.values():
        for name, link in node.get("inputs", {}).items():
            if not (isinstance(link, list) and len(link) == 2 and str(link[0]) == bridge_id and link[1] in (1, 2)):
                continue
            if method == 1:
                node["inputs"][name] = sources[link[1] - 1]
            else:
                # Show Anything and downstream users still receive a linked STRING.
                if empty_text_id is None:
                    empty_text_id = f"{bridge_id}:empty_prompt"
                    while empty_text_id in prompt:
                        empty_text_id += "_"
                node["inputs"][name] = [empty_text_id, 0]
    if empty_text_id is not None:
        prompt[empty_text_id] = {"class_type": "PrimitiveString", "inputs": {"value": ""}}


def idle_layout_outputs(prompt, controls_link):
    for node_id, node in prompt.items():
        inputs = node.get("inputs", {})
        if node.get("class_type") == "MossLayoutDraftPreview" and inputs.get("mode") == controls_link:
            yield node_id
        if node.get("class_type") == "CreateBoundingBoxes":
            planner = inputs_of(prompt, inputs.get("editor_state"), "MossLayoutPlan", 1)
            if planner is not None and planner.get("mode") == controls_link:
                yield node_id


def isolate_prompt_routes(payload):
    prompt = payload.get("prompt")
    if not isinstance(prompt, dict):
        return payload
    excluded_outputs = set()
    for switch, slots, method, bridge, bridge_id, controls_link in list(route_contexts(prompt)):
        for slot in slots:
            if slot != slots[method - 1]:
                switch.pop(slot, None)
        if method == 3:
            # Drop the old bypass input, which can form a cycle with a three-way switch.
            bridge.pop("original_prompt", None)
            bridge["unified_switch"] = True
        else:
            bypass_prompt_displays(prompt, bridge, bridge_id, method)
            excluded_outputs.update(idle_layout_outputs(prompt, controls_link))

    if excluded_outputs:
        targets = payload.get("partial_execution_targets")
        if targets is None:
            # The native bounding-box editor is itself an independent output.
            targets = [
                node_id for node_id, node in prompt.items()
                if getattr(NODE_CLASS_MAPPINGS.get(node.get("class_type")), "OUTPUT_NODE", False)
            ]
        payload["partial_execution_targets"] = [
            str(node_id) for node_id in targets if str(node_id) not in excluded_outputs
        ]
    return payload
