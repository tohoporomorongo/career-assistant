# Logistics Plus — AI Engineer (LLM Agents)

A 90-minute technical interview with the team lead and an AI engineer.

## Questions

- How does tool calling differ from asking a model to return JSON with a function name? I explained that models learn the tool format, the API validates the tool name, and arguments arrive in a separate block.
- How do you keep an agent from looping? Set a step limit and a timeout for the entire run.
- How do you choose a RAG chunk size? It depends on the documents. Start with overlapping chunks of 500–800 tokens and evaluate them on test questions.
- What if a prompt change makes answers worse? Run the same test questions before and after the change.

## Live coding

Write a function that calls an LLM and retries HTTP 429 responses with exponential backoff.

## Outcome

Invited to the final round. My RAG answers were strong, but I struggled to estimate the cost of 1,000 conversations.
