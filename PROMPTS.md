# Prompt log

Tool: Claude Code (Claude Opus 5.6). Prompts are verbatim; outcomes are short notes.

## 1. The assignment

> Build a small wallet app for 4 seeded users: Asha (u1), Ravi (u2), Meena (u3), Kiran (u4). Each starts with ₹1,000.00.
> Backend
> GET /api/users returns all 4 users with id, name and balance.
> POST /api/transfers with { fromUserId, toUserId, amount } moves money and returns 201 with the transfer. amount is a JSON number in rupees with at most 2 decimals.
> Reject bad requests without changing any balance: invalid amount or same sender and receiver → 400. Unknown user → 404. Not enough balance → 422.
> Every transfer request carries an Idempotency-Key header. The same key sent again returns the first response and moves no money. Missing key → 400.
> GET /api/users/:id/transactions returns that user’s transfers, newest first, each marked sent or received.
> Frontend
> An “Acting as” dropdown at the top, a list of all balances, and a Send form (receiver, amount). We will open two tabs acting as different users.
> The current user’s transaction history, and balances in other tabs update within 3 seconds without reloading. Polling is fine; SSE or WebSocket is a bonus.
> The total of all balances must always be ₹4,000.00. In-memory storage is fine. Use any AI tool. Keep your prompt log.
>
> before starting anything pick the right stack depending on the apps specifications also list down the key edge cases about this and possibilities that can break this application create a spec file first grill me around this create a decision log md file which will note down all the key decisions we took with the trade offs and begin

**Outcome:** Claude recommended a stack, listed 13 ways the app could break, and asked eight questions in two rounds.

| Question | Answer |
|---|---|
| Which stack? | TypeScript: Express + React |
| Same key, different body? | Replay the first response |
| Same key after a 422? | Replay the 422 |
| How do other tabs update? | SSE with polling fallback |
| What if the reply to a send is lost? | Lock the form, offer Retry |
| Where does a tab remember its user? | In the URL, `?user=u2` |
| What goes in the prompt log? | Prompts and outcomes |
| Version control? | Local repository, a commit per step |

Claude then wrote a first plan. It was not approved; the next prompt followed.

## 2. Raising the bar

> Build a polished, production-quality mini wallet application based on the provided assignment.
>
> Before coding, carefully understand all requirements and plan a clean, scalable folder structure with proper separation of concerns. Follow SOLID principles, clean architecture, reusable components, modular code, consistent naming conventions, and maintainable patterns.
>
> Implement every backend and frontend requirement accurately, with special attention to secure money transfers, atomic balance updates, idempotency, input validation, error handling, and data consistency.
>
> Go beyond the basic requirements wherever practical:
> - Add live balance and transaction updates across multiple browser tabs.
> - Implement robust edge-case handling and meaningful API responses.
> - Add loading states, skeletons, toast notifications, empty states, and helpful error messages.
> - Include meaningful automated tests.
> - Document the architecture and important implementation decisions.
> - Maintain a prompt log documenting AI assistance.
>
> **UI/UX is a major priority.** Create a premium fintech-style interface with excellent visual hierarchy, beautiful typography, thoughtful spacing, subtle animations, responsive layouts, polished transaction cards, attractive balance displays, and intuitive interactions. Avoid generic AI-generated dashboard aesthetics. Make it feel like a real, professionally designed banking product.
>
> Think through the architecture before implementation, keep the code clean, and ensure every assignment requirement works end-to-end. Do not leave placeholder functionality or incomplete features. Test the complete application before considering it finished.

**Outcome:** A second plan with a layered architecture, wider tests, and an interface built around one shared ₹4,000. The owner approved it.
