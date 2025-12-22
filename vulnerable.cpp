#include <iostream>
#include <cstring>
#include <cstdio>

// 示例：缓冲区溢出漏洞
// DeepAudit 应该能识别出 strcpy 没做边界检查，以及 gets 的不安全使用
void process_user_input() {
    char buffer[32];
    char name[16];
    
    printf("请输入您的昵称: ");
    // 漏洞 1: gets 函数不检查缓冲区长度，会导致溢出
    // 现代编译器通常会警告，安全审计工具应能识别出
    gets(name); 
    
    printf("你好, %s! 请输入一段描述: ", name);
    
    char large_input[128];
    // 漏洞 2: scanf %s 不检查长度
    scanf("%s", large_input);
    
    // 漏洞 3: strcpy 不检查目标缓冲区长度
    strcpy(buffer, large_input);
    
    printf("描述已处理: %s\n", buffer);
}

int main() {
    process_user_input();
    return 0;
}
