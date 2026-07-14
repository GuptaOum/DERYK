"""
Empty LangGraph frame for the DERYK agent runtime.

This is scaffolding only: the graph compiles and runs, but the single node
returns a hardcoded placeholder — there is no LLM, no tools, and no MCP yet.

To make it real later, swap the body of `respond_node` for a Bedrock (Claude)
call, add tool nodes, and branch to specialized agents. The rest of the app
(the /chats/{id}/messages endpoint) already talks to this graph, so nothing
downstream needs to change when the node gets a real brain.
"""

from typing import TypedDict

from langgraph.graph import END, START, StateGraph


class AgentState(TypedDict):
    """State passed between nodes. For now it just carries the conversation."""

    user_message: str
    reply: str


_PLACEHOLDER_REPLY = (
    "This is a placeholder response from the LangGraph frame - the graph runs, "
    "but no agent/LLM is wired up yet."
)


def respond_node(state: AgentState) -> AgentState:
    """The only node. Replace this body with a real Bedrock call later."""
    return {"reply": _PLACEHOLDER_REPLY}


def _build_graph():
    graph = StateGraph(AgentState)
    graph.add_node("respond", respond_node)
    graph.add_edge(START, "respond")
    graph.add_edge("respond", END)
    return graph.compile()


# Compiled once at import time and reused per request.
agent_graph = _build_graph()


def run_agent(user_message: str) -> str:
    """Run the graph for one user turn and return the reply text."""
    result = agent_graph.invoke({"user_message": user_message, "reply": ""})
    return result["reply"]
