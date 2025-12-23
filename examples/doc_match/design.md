# User Management System Design Document

## 1. Overview
This document outlines the design for the User Management Module in the C++ backend system. This module is responsible for managing user lifecycle including creation, authentication, and deletion.

## 2. Architecture
The system follows a modular architecture. The `UserManager` class encapsulates all user-related operations.

### 2.1 Class Diagram (`UserManager`)
*   **Class Name**: `UserManager`
*   **Responsibility**: Maintain user records in memory.

## 3. Detailed Design

### 3.1 Data Structures
*   **Storage**: User data MUST be stored in a `std::unordered_map<int, User>` where the key is the `user_id` and the value is the `User` object. This is required to ensure O(1) average time complexity for user lookups.
*   **User Struct**:
    *   `int id`: Unique identifier.
    *   `std::string username`: User's display name.
    *   `std::string password_hash`: **Securely hashed** password.

### 3.2 Interfaces

#### 3.2.1 Create User
*   **Function Signature**: `bool CreateUser(const std::string& username, const std::string& password)`
*   **Behavior**:
    1.  Generates a unique ID for the new user.
    2.  Hashes the provided `password` using **SHA-256** with a random salt.
    3.  Stores the user in the internal map.
    4.  Returns `true` if successful, `false` if username already exists.

#### 3.2.2 Authenticate User
*   **Function Signature**: `bool AuthenticateUser(const std::string& username, const std::string& password)`
*   **Behavior**:
    1.  Look up user by username.
    2.  Hash the provided `password` with the stored salt.
    3.  Compare the hash with the stored `password_hash`.
    4.  Returns `true` if match, `false` otherwise.

#### 3.2.3 Delete User
*   **Function Signature**: `bool DeleteUser(int user_id)`
*   **Behavior**:
    1.  Removes the user with the given ID from storage.
    2.  Returns `true` if found and deleted, `false` otherwise.

## 4. Security Requirements
*   **R-SEC-01**: Passwords **MUST NOT** be stored in plain text.
*   **R-SEC-02**: Passwords **MUST** be hashed using SHA-256 or better.
*   **R-SEC-03**: Memory usage must be minimized; do not duplicate user objects.
