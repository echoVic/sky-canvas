#!/usr/bin/env bash
# 在已装好 Mesa lavapipe 的 Linux 上原生跑 inkgpu 测试：开发机（经 linux-remote.sh）与 CI 容器共用。
# 前提：Mesa 25（Debian trixie，或 Debian 12 的 bookworm-backports）。bookworm 自带的 22.3 会被 Dawn 拒绝。
# 用法（任意目录）：bash packages/inkgpu/scripts/linux-test.sh
#   加 INKGPU_UPDATE_GOLDEN=1 时重写 test/golden/linux/*.png
set -euo pipefail
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"

shopt -s nullglob
icds=(/usr/share/vulkan/icd.d/lvp_icd*.json)
export VK_ICD_FILENAMES="${VK_ICD_FILENAMES:-${icds[0]:-}}"
if [ -z "$VK_ICD_FILENAMES" ]; then
  echo "[inkgpu] 找不到 /usr/share/vulkan/icd.d/lvp_icd*.json，请先安装 Mesa 25 的 mesa-vulkan-drivers" >&2
  exit 1
fi
if [ -z "${XDG_RUNTIME_DIR:-}" ]; then
  XDG_RUNTIME_DIR="$(mktemp -d)"
  export XDG_RUNTIME_DIR
fi
# 拿不到 adapter 时让 GPU 测试失败，而不是跳过
export INKGPU_REQUIRE_GPU=1
export COREPACK_ENABLE_DOWNLOAD_PROMPT=0
echo "[inkgpu] ICD: $VK_ICD_FILENAMES"
echo "[inkgpu] Mesa: $(dpkg-query -W -f='${Version}' mesa-vulkan-drivers 2>/dev/null || echo unknown)"

# 没有全局 pnpm 时用 corepack，按根 package.json 的 packageManager 取版本
pnpm=(pnpm)
command -v pnpm > /dev/null || pnpm=(corepack pnpm)
cd "$REPO_DIR"
"${pnpm[@]}" install --frozen-lockfile --filter inkgpu > /tmp/inkgpu-install.log 2>&1 \
  || { cat /tmp/inkgpu-install.log; exit 1; }
"${pnpm[@]}" --filter inkgpu test
