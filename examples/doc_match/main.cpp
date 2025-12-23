#include <iostream>
#include "UserManager.h"

int main() {
    UserManager userMgr;

    if (userMgr.CreateUser("alice", "secret123")) {
        std::cout << "User alice created successfully." << std::endl;
    }

    if (userMgr.AuthenticateUser("alice", "secret123")) {
        std::cout << "User alice authenticated successfully." << std::endl;
    }

    if (userMgr.RemoveUser(1)) {
        std::cout << "User alice removed successfully." << std::endl;
    }

    return 0;
}
