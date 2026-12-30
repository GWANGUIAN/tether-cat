# mac-runner.mjs가 별도 계정에서 실행합니다. 직접 실행하지 않습니다.
# 인자: 러너 주소, SHA-256, 저장소. 표준 입력: 일회용 등록 정보
set -euo pipefail
if [ "$(id -un)" != ci-runner ]; then
  echo '전용 계정에서만 실행합니다. scripts/mac-runner.mjs를 쓰세요.' >&2
  exit 1
fi
url=$1 sha256=$2 repo=$3
IFS= read -r jit_config

# 매번 새로 받아, 앞 작업이 바꾼 러너나 소스가 남지 않게 합니다.
dir="$HOME/tethercat-runner"
rm -rf "$dir"
mkdir -m 700 "$dir"
# 정하지 않으면 /tmp를 써서, 다른 계정이 만든 같은 이름의 파일 때문에 빌드가 실패합니다.
export TMPDIR="$dir/tmp"
mkdir "$TMPDIR"
trap 'cd /; rm -rf "$dir"' EXIT
cd "$dir"
curl -fsSL --retry 3 -o runner.tar.gz "$url"
echo "$sha256  runner.tar.gz" | shasum -a 256 -c - > /dev/null
tar xzf runner.tar.gz
rm runner.tar.gz

# 외부 PR도 워크플로에 이 러너의 라벨을 적을 수 있습니다. 작업의 첫 단계 전에 확인합니다.
# 실패로 끝내기만 하면 `if: always()` 단계가 실행될 수 있어, 이 계정의 프로세스를 모두 끝냅니다.
cat > check-job.sh <<HOOK
#!/bin/bash
allowed='^$repo/\.github/workflows/release\.yml@refs/(heads/main|tags/v[0-9.]+)\$'
if [[ ! "\${GITHUB_WORKFLOW_REF:-}" =~ \$allowed ]]; then
  echo "배포가 아닌 작업이라 러너를 끕니다: \${GITHUB_WORKFLOW_REF:-알 수 없음}"
  /usr/bin/pkill -KILL -u "\$(/usr/bin/id -u)"
  exit 1
fi
HOOK
chmod 500 check-job.sh

export ACTIONS_RUNNER_HOOK_JOB_STARTED="$dir/check-job.sh"
export ACTIONS_RUNNER_INPUT_JITCONFIG="$jit_config"
./run.sh
