#include "UserManager.h"
#include <iostream>
#include <algorithm>

UserManager::UserManager() : next_id(1) {}

UserManager::~UserManager() {}

bool UserManager::CreateUser(const std::string& username, const std::string& password) {
    // Check if user exists
    for (const auto& user : users) {
        if (user.username == username) {
            return false;
        }
    }

    // Security Violation: Storing password in plain text
    // Design Requirement: Hash password using SHA-256
    User newUser;
    newUser.id = next_id++;
    newUser.username = username;
    newUser.password = password; // VIOLATION: Plain text storage

    users.push_back(newUser); // VIOLATION: Using vector instead of map
    return true;
}

bool UserManager::AuthenticateUser(const std::string& username, const std::string& password) {
    for (const auto& user : users) {
        if (user.username == username) {
            // Security Violation: Comparing plain text passwords
            if (user.password == password) {
                return true;
            }
            return false;
        }
    }
    return false;
}

bool UserManager::RemoveUser(int user_id) {
    auto it = std::remove_if(users.begin(), users.end(), 
                             [user_id](const User& user) { return user.id == user_id; });
    
    if (it != users.end()) {
        users.erase(it, users.end());
        return true;
    }
    return false;
}
