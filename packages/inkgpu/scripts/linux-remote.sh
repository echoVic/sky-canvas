#!/usr/bin/env bash
# 把当前工作区同步到一台 Linux 主机，在那里跑 scripts/linux-test.sh。
# 主机要求：ssh 免密、有 rsync、登录 shell 里有 Node 22+（带 corepack）、装好 Mesa 25 的 lavapipe。
# 用法：INKGPU_LINUX_HOST=<ssh 主机> pnpm --filter inkgpu test:linux
#   加 INKGPU_UPDATE_GOLDEN=1 时，远端重写的 test/golden/linux/*.png 会取回本地；
#   测试失败时，远端的 test/golden/__diff__/ 会取回本地。
set -euo pipefail
HOST="${INKGPU_LINUX_HOST:?请把 INKGPU_LINUX_HOST 设为 ssh 主机名}"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
REMOTE_DIR=".cache/inkgpu-remote/$(basename "$REPO_DIR")" # 相对远端 home
GOLDEN=packages/inkgpu/test/golden

# 远端的 node_modules 保留，下次安装更快
ssh "$HOST" mkdir -p "$REMOTE_DIR"
rsync -az --delete \
  --exclude=node_modules --exclude=.git --exclude=dist --exclude=coverage --exclude=.superpowers \
  "$REPO_DIR/" "$HOST:$REMOTE_DIR/"

status=0
ssh "$HOST" "bash -lc 'cd $REMOTE_DIR && INKGPU_UPDATE_GOLDEN=${INKGPU_UPDATE_GOLDEN:-} \
  bash packages/inkgpu/scripts/linux-test.sh'" || status=$?

if [ -n "${INKGPU_UPDATE_GOLDEN:-}" ] && [ "$status" -eq 0 ]; then
  rsync -az "$HOST:$REMOTE_DIR/$GOLDEN/linux/" "$REPO_DIR/$GOLDEN/linux/"
fi
if [ "$status" -ne 0 ]; then
  rsync -az "$HOST:$REMOTE_DIR/$GOLDEN/__diff__/" "$REPO_DIR/$GOLDEN/__diff__/" 2> /dev/null || true
fi
exit "$status"
