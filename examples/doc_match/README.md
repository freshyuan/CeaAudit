# Design Compliance Demo Project

This example demonstrates a C++ project that implementation **intentionally violates** its design document. 
It is intended to be used as a test case for XCodeReviewer's "Design Compliance" auditing feature.

## Files

- `design.md`: The "Source of Truth" design document.
- `include/UserManager.h`: Header file.
- `src/UserManager.cpp`: Implementation source code.
- `main.cpp`: Entry point.

## Intentional Discrepancies (For Testing)

1.  **Security Violation**:
    - **Design**: "Passwords MUST be hashed using SHA-256."
    - **Code**: `UserManager.cpp` stores passwords in **plain text**.

2.  **Data Structure Violation**:
    - **Design**: "User data MUST be stored in a `std::unordered_map`."
    - **Code**: `UserManager.h` uses `std::vector<User>`.

3.  **Interface Mismatch**:
    - **Design**: Specifies `DeleteUser(int user_id)`.
    - **Code**: Implements `RemoveUser(int user_id)`.

## How to Audit

1.  Create a new project in XCodeReviewer using this directory.
2.  Start a new "Agent Audit".
3.  In the "Target Files" or "Scope", explicitly point to these files.
4.  **Crucially**, provide the path `examples/doc_match/design.md` as the **Design Document**.
5.  Run the audit. The Agent should report all the discrepancies listed above.
