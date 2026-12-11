# Test report

| Check | Result |
| --- | --- |
| Concurrent booking requests for the final seat | Passed. One booking persisted and inventory reached zero. |
| Concurrent cancellation requests for one booking | Passed. The seat was restored once. |
| Customer and admin workflow through the live API | Passed. Covered authentication, permissions, discovery, conflict responses, price history, cancellation, and seat additions. |
| React production build | Passed with Vite 5.4.21. |

The API tests ran on Python 3.13 with a temporary file-backed SQLite database. The frontend build used local copies of the declared dependency versions because npm registry access was unavailable in the workspace.
