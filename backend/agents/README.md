# DERYK Agent Runtime (`backend/agents/`)

This folder holds the LangGraph agent runtime. Right now it is an **empty
frame**: a graph that compiles and runs but does nothing intelligent yet. This
doc is the map for the AI/ML team to grow it into the real multi-agent system.

## What's here

| File | Role |
| --- | --- |
| `graph.py` | The LangGraph graph: `AgentState`, one placeholder node, `run_agent()` |
| `__init__.py` | Makes `agents` an importable package |

## How it connects to the app

The FastAPI endpoint `POST /chats/{id}/messages` (in `backend/main.py`) does:

```
save user message  ->  reply = run_agent(user_message)  ->  stream reply (SSE)  ->  save assistant message
```

**`run_agent()` is the single seam between the web app and the agent.** As long
as it keeps taking a string and returning a string (or you extend it, see
below), the frontend, streaming, and persistence never need to change. Build
the whole agent behind this function.

## The frame today

```python
class AgentState(TypedDict):
    user_message: str
    reply: str

def respond_node(state):          # <-- the one place to add a brain
    return {"reply": _PLACEHOLDER_REPLY}

graph = StateGraph(AgentState)
graph.add_node("respond", respond_node)
graph.add_edge(START, "respond")
graph.add_edge("respond", END)
agent_graph = graph.compile()
```

`START -> respond -> END`. That's it.

---

## Extension recipes

### 1. Give it a real brain (AWS Bedrock / Claude)

Only `respond_node` changes. Add a Bedrock client and call it:

```python
import boto3, json
_bedrock = boto3.client("bedrock-runtime", region_name=os.environ["AWS_REGION"])

def respond_node(state: AgentState) -> AgentState:
    resp = _bedrock.invoke_model(
        modelId=os.environ["BEDROCK_MODEL_ID"],   # e.g. a Claude model id on Bedrock
        body=json.dumps({
            "anthropic_version": "bedrock-2023-05-31",
            "max_tokens": 1024,
            "messages": [{"role": "user", "content": state["user_message"]}],
        }),
    )
    text = json.loads(resp["body"].read())["content"][0]["text"]
    return {"reply": text}
```

Add to `backend/.env`: `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`
(or use an instance role), `BEDROCK_MODEL_ID`. Add `boto3` to `requirements.txt`.
Nothing else in the app changes.

### 2. Pass real conversation history (not just the last message)

The `messages` table already stores the full per-chat history. Widen the seam so
the agent sees context:

- In `main.py`, load `chat.messages` and pass them into `run_agent(...)`.
- Change `AgentState` to carry a `messages: list` instead of a single string, and
  feed that list to Bedrock's `messages` param.

### 3. Add tools

Give a node tools and let the model decide when to call them:

```python
def tool_node(state): ...          # runs a tool, writes result back to state
graph.add_node("tools", tool_node)
graph.add_conditional_edges("respond", should_call_tool, {"tools": "tools", "end": END})
graph.add_edge("tools", "respond")   # loop back after the tool runs
```

This is the standard LangGraph tool-use loop (model -> tool -> model -> ...).

### 4. Multiple specialized agents + a supervisor

The product vision is many agents (the sidebar categories: Flight Records,
Telemetry Studio, Mission Studio, ...). Pattern: a **supervisor** node routes to
one specialized node, each with its own system prompt + allowed tools.

```python
def supervisor(state): ...   # decide which specialist handles this turn
graph.add_node("supervisor", supervisor)
graph.add_node("flight_records", flight_records_agent)
graph.add_node("telemetry", telemetry_agent)
graph.add_conditional_edges("supervisor", pick_specialist, {
    "flight_records": "flight_records",
    "telemetry": "telemetry",
})
```

Keep each specialist a small, focused node. The supervisor is just a router.

### 5. Connect external tools over MCP

DERYK is meant to be an **MCP client** talking to many tool servers (Slack,
GitHub, the phone-remote server, etc.). Add an MCP client layer that reads each
user's connected tools (a future `connections` table), opens MCP sessions, and
exposes those tools to the tool node in recipe #3. Do this per request so each
user only gets their own connected tools.

---

## Run / test locally

The frame runs with **no AWS or LLM setup** — great for testing plumbing:

```bash
cd backend
uvicorn main:app --reload --port 8000
```

Then (from the app, or curl with a bearer token):

```
POST /chats            -> create a chat
POST /chats/{id}/messages  {"content": "hi"}  -> streams the graph's reply (SSE)
GET  /chats/{id}/messages  -> both messages persisted
```

You can also exercise the graph directly, no server needed:

```bash
python -c "from agents.graph import run_agent; print(run_agent('hi'))"
```

## Guardrails as it grows

- Keep `run_agent()` (or its successor) the **only** thing `main.py` imports from
  here — don't let web concerns leak into the graph or vice versa.
- Load model/tool config from env, never hardcode credentials.
- Do per-user tool/credential lookups inside the request, so one user can't reach
  another's connected tools.
