# PayFlow — Mid-Level Node.js Developer

First technical interview, one hour.

## Questions

- In what order do Node.js promise callbacks, process.nextTick callbacks, and timers run?
- Which operations block the event loop, and when should you use worker_threads?
- How can statement_timeout limit PostgreSQL query duration?
- What transaction isolation levels does PostgreSQL support? What is a phantom read?
- How would you make a payment idempotent? Use an idempotency key and a unique index.

## Coding exercise

Two concurrent handlers read the balance before an await and overwrite each other's changes. Fix the race with an atomic UPDATE.

## Outcome

Rejected. I struggled with transactions and indexes. Review B-trees, composite indexes, and EXPLAIN.
