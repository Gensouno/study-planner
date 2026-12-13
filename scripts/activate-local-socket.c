#include <errno.h>
#include <fcntl.h>
#include <launch.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

int main(int argc, char **argv) {
    if (argc != 3) {
        fprintf(stderr, "Usage: activate-local-socket /absolute/path/to/node /absolute/path/to/serve-activated.mjs\n");
        return 2;
    }

    int *sockets = NULL;
    size_t count = 0;
    const int result = launch_activate_socket("PlannerHTTP", &sockets, &count);
    if (result != 0 || count != 1) {
        fprintf(stderr, "Could not obtain PlannerHTTP: %s\n", result ? strerror(result) : "expected one TCP socket");
        free(sockets);
        return 1;
    }

    const int socket_fd = sockets[0];
    free(sockets);
    const int inherited_fd = 3;
    if (socket_fd != inherited_fd) {
        if (dup2(socket_fd, inherited_fd) == -1) {
            perror("dup2");
            return 1;
        }
        close(socket_fd);
    }
    if (fcntl(inherited_fd, F_SETFD, 0) == -1) {
        perror("fcntl");
        return 1;
    }

    execv(argv[1], &argv[1]);
    perror("execv");
    return errno == ENOENT ? 127 : 126;
}
