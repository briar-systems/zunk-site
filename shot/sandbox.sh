#!/bin/sh
# run a command with a made-up home and user, and no network
#
#   sandbox.sh HOME ZUNK COMMAND...
#
# HOME is the folder that is /home/you inside, and ZUNK the program that is on the path there. the
# passwd and group files are taken from the folder etc next to HOME.
set -eu

home=$1
zunk=$2
shift 2

exec bwrap \
    --unshare-all --die-with-parent --hostname tide \
    --ro-bind /usr /usr --symlink usr/bin /bin --symlink usr/lib /lib --symlink usr/lib /lib64 \
    --ro-bind /etc/ld.so.cache /etc/ld.so.cache \
    --ro-bind "$home/../etc/passwd" /etc/passwd --ro-bind "$home/../etc/group" /etc/group \
    --proc /proc --dev /dev --tmpfs /tmp \
    --bind "$home" /home/you --ro-bind "$zunk" /opt/zunk/bin/zunk \
    --chdir /home/you/dev/tidepool \
    --clearenv \
    --setenv HOME /home/you --setenv USER you --setenv PATH /opt/zunk/bin:/usr/bin \
    --setenv TERM xterm-256color --setenv COLORTERM truecolor --setenv LANG C.UTF-8 \
    --setenv PYTHONDONTWRITEBYTECODE 1 \
    "$@"
