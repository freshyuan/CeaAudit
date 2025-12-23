#ifndef USER_MANAGER_H
#define USER_MANAGER_H

#include <string>
#include <vector>

struct User {
    int id;
    std::string username;
    std::string password; // Storing plain text password (Violation of Design)
};

class UserManager {
public:
    UserManager();
    ~UserManager();

    // Matching signature
    bool CreateUser(const std::string& username, const std::string& password);
    
    // Authenticate signature matches
    bool AuthenticateUser(const std::string& username, const std::string& password);

    // Mismatched signature (Design says DeleteUser, implementation uses RemoveUser)
    bool RemoveUser(int user_id);

private:
    // Mismatched data structure (Design says unordered_map, implementation uses vector)
    std::vector<User> users;
    int next_id;
};

#endif // USER_MANAGER_H
