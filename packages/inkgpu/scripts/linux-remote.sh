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

# 只同步 git 认可的文件（已跟踪 + 未跟踪且未被忽略，含未提交的新文件）。
# 排除表由 git 生成，覆盖所有忽略来源（.gitignore、.git/info/exclude、core.excludesFile），
# 已跟踪但命中忽略规则的文件也排除。规则以 / 锚定到仓库根；含通配符的路径转义成字面量。
rules="$(mktemp)"
trap 'rm -f "$rules"' EXIT
git -C "$REPO_DIR" ls-files -z --cached --others --ignored --exclude-standard --directory |
  while IFS= read -r -d '' entry; do
    if [[ $entry == *[\*\?\[]* ]]; then
      entry="${entry//\\/\\\\}" entry="${entry//\*/\\*}" entry="${entry//\?/\\?}" entry="${entry//\[/\\[}"
    fi
    printf '/%s\0' "$entry"
  done > "$rules"

# --delete-excluded 让远端也删掉被排除的文件（包括以前同步过去的忽略文件、旧的 __diff__）；
# 只有 node_modules 受保护，远端依赖保留，下次安装更快
ssh "$HOST" "mkdir -p $(printf %q "$REMOTE_DIR")"
rsync -az --delete --delete-excluded --filter='P node_modules/' --exclude=/.git \
  --from0 --exclude-from="$rules" "$REPO_DIR/" "$HOST:$REMOTE_DIR/"

status=0
remote_cmd="cd $(printf %q "$REMOTE_DIR") && INKGPU_UPDATE_GOLDEN=$(printf %q "${INKGPU_UPDATE_GOLDEN:-}") bash packages/inkgpu/scripts/linux-test.sh"
ssh "$HOST" "bash -lc $(printf %q "$remote_cmd")" || status=$?

if [ -n "${INKGPU_UPDATE_GOLDEN:-}" ] && [ "$status" -eq 0 ]; then
  rsync -az "$HOST:$REMOTE_DIR/$GOLDEN/linux/" "$REPO_DIR/$GOLDEN/linux/"
fi
if [ "$status" -ne 0 ]; then
  rsync -az "$HOST:$REMOTE_DIR/$GOLDEN/__diff__/" "$REPO_DIR/$GOLDEN/__diff__/" 2> /dev/null || true
fi
exit "$status"
