from collections.abc import Callable
from dataclasses import dataclass
from inspect import getdoc

from pydantic import BaseModel

from .search import SearchFilters, search_vacancies


@dataclass(frozen=True)
class Tool:
    handler: Callable[[str], dict]
    parameters: type[BaseModel]

    def definition(self) -> dict:
        return {
            "type": "function",
            "name": self.handler.__name__,
            "description": getdoc(self.handler),
            "parameters": self.parameters.model_json_schema(),
            "strict": True,
        }


TOOLS = (Tool(search_vacancies, SearchFilters),)
TOOL_DEFINITIONS = [tool.definition() for tool in TOOLS]
TOOL_HANDLERS = {tool.handler.__name__: tool.handler for tool in TOOLS}
