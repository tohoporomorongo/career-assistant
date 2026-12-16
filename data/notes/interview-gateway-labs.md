# Gateway Labs — Node.js Developer (AI Infrastructure)

Technical interview, 80 minutes.

## Questions

- How would you proxy a streaming LLM response through Node.js? We discussed SSE, res.write(), backpressure, and using AbortController when the client disconnects.
- How would you track tokens and costs by team for streamed responses? The usage data arrives at the end of the stream. Publish it to Kafka and aggregate it.
- Which provider errors should trigger retries? We discussed retrying 429 and 5xx responses, skipping 400 responses, and using exponential backoff with jitter.
- How would you implement a rate limiter? I described a token bucket in Redis.

## Live coding

Build an asynchronous task pool in Node.js that limits concurrent requests to an LLM API.

## Outcome

Final interview next week.
