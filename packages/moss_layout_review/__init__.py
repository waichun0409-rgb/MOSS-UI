"""Prepare, preview, and reuse MOSS-Image layout drafts in ComfyUI."""
from .nodes import NODE_CLASS_MAPPINGS, NODE_DISPLAY_NAME_MAPPINGS
from .prompt_routing import isolate_prompt_routes
from server import PromptServer

PromptServer.instance.add_on_prompt_handler(isolate_prompt_routes)

# Keep scripts from older installs out of ComfyUI's extension discovery.
WEB_DIRECTORY = "./web_v1_1_4"

print("[MOSS Layout Review 1.1.4] Backend loaded", flush=True)
