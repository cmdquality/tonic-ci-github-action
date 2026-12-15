# Changelog

## [1.1.0](https://github.com/cmdquality/tonic-ci-github-action/compare/v1.0.0...v1.1.0) (2026-12-15)


### Features

* **action:** generate fallback JUnit XML when backend provides none ([b5d6434](https://github.com/cmdquality/tonic-ci-github-action/commit/b5d643478ad333a77385bbc3b88003e0bb879224))
* **action:** generate fallback JUnit XML when backend provides none ([dd35ec8](https://github.com/cmdquality/tonic-ci-github-action/commit/dd35ec86afa01720fb2a811b5fdf1acf3819b4eb))
* add commitTimestamp to BuildContext for feedback time metrics ([e1f3bc7](https://github.com/cmdquality/tonic-ci-github-action/commit/e1f3bc795b77c86f40fd602568cd89f6f449b860))
* **auth:** align token exchange with CI token endpoint contract ([3d3c404](https://github.com/cmdquality/tonic-ci-github-action/commit/3d3c4046b4e5667bce2b95e22fe7c69fe3406b17))
* BRS-aligned implementation with full action flow ([6d2ee86](https://github.com/cmdquality/tonic-ci-github-action/commit/6d2ee86c9d62411364c7c9faed946bf154fb59ea))
* **build-context:** send prNumber to backend for PR traceability (BRS §8.1) ([d30dc7d](https://github.com/cmdquality/tonic-ci-github-action/commit/d30dc7dea07befe353185947925f528e79519403))
* **build-context:** send prNumber to backend for PR traceability (BRS §8.1) ([77b515f](https://github.com/cmdquality/tonic-ci-github-action/commit/77b515f00e81c6f360680c687d00355f9eea519c))
* **build-number:** pass GITHUB_RUN_NUMBER to pipeline trigger ([4812a62](https://github.com/cmdquality/tonic-ci-github-action/commit/4812a62dd40d1c205272d41c904c0960c288a6b5))
* **cicd:** add branch opt-in, triggerType, commitTimestamp and 3-month audit TTL ([daef25f](https://github.com/cmdquality/tonic-ci-github-action/commit/daef25fe0ff921ee3b4ddbea85cd25b4bbe27a3a))
* **cicd:** rewrite action for public CI/CD API (ci.dev.tonicsuite.io) ([88cfb3f](https://github.com/cmdquality/tonic-ci-github-action/commit/88cfb3f72cd7e315739b4d2f781f254bbb9676e8))
* **cicd:** rewrite action for public CI/CD API (ci.dev.tonicsuite.io) ([64f5470](https://github.com/cmdquality/tonic-ci-github-action/commit/64f5470ddd48971cd870f83db02d6a8f16930400))
* **cicd:** Tonic CI GitHub Action — full implementation with telemetry and BRS alignment ([fc6ef93](https://github.com/cmdquality/tonic-ci-github-action/commit/fc6ef9366c1ece4a00b174e54d20654b9ac59658))
* **release:** add release-please for automated semantic versioning (BRS NFR-10) ([4e104d8](https://github.com/cmdquality/tonic-ci-github-action/commit/4e104d8500a70565e666209d9d88e4a67491be7f))
* scaffold tonic-ci-github-action (TypeScript, Node 20) ([ce712b0](https://github.com/cmdquality/tonic-ci-github-action/commit/ce712b04c68d67343734d40890d8f5da3fb6009b))
* **summary:** explain 0-test failures, list failed tests, fix JUnit fallback ([4c17eab](https://github.com/cmdquality/tonic-ci-github-action/commit/4c17eab6e03fac8b17a7b6d740bda849a53239ab))
* Tonic CI GitHub Action — BRS-aligned flow, token exchange, CI-reproducible dist (TSB-5663) ([313a48e](https://github.com/cmdquality/tonic-ci-github-action/commit/313a48eb3d815270f91e60dcbc9de19c02ba789a))
* **verdict:** add CANCELLED as a valid run verdict ([1c7c348](https://github.com/cmdquality/tonic-ci-github-action/commit/1c7c348e027be7a62266e02e21b62cf43a214860))


### Bug Fixes

* align action with BRS (US-024) inputs/outputs ([fe70063](https://github.com/cmdquality/tonic-ci-github-action/commit/fe7006350e23b76c24547e9b38f60880bedbd763))
* **ci:** drop dist verify step — ncc output differs across platforms ([d69bf73](https://github.com/cmdquality/tonic-ci-github-action/commit/d69bf73b1c412cc096ede16db9548a076d4c5864))
* **ci:** fix lint error and update tests for branch opt-in ([a9431fc](https://github.com/cmdquality/tonic-ci-github-action/commit/a9431fc30c90f8c1271bec69912a99e6794d348a))
* **ci:** grant contents: write so bot can push rebuilt dist ([2429d0b](https://github.com/cmdquality/tonic-ci-github-action/commit/2429d0bc7f9dea8a46f8fb99403680da9bc5ebbc))
* **ci:** push rebuilt dist to named branch, not detached HEAD ([f9f08bb](https://github.com/cmdquality/tonic-ci-github-action/commit/f9f08bbc9fc87dda89e5b40801758cd8271151ba))
* **ci:** replace auto-commit dist with a staleness check ([df12e10](https://github.com/cmdquality/tonic-ci-github-action/commit/df12e108d4c96c984cbf5b8dcfa6e33a4dee93f2))
* **client:** call /ci/pipeline-test-runs instead of /ci/runs ([dc727dc](https://github.com/cmdquality/tonic-ci-github-action/commit/dc727dc055a4f1b392066a2ba3bc2a3d05c8a122))
* **config:** hardcode prod API base URL and rebuild dist ([24e84b4](https://github.com/cmdquality/tonic-ci-github-action/commit/24e84b4253dad87ae326e8728670b907b9c9382d))
* **deps:** downgrade http-client to 2.x and fix high vulns via overrides ([83518d9](https://github.com/cmdquality/tonic-ci-github-action/commit/83518d95817f9bdd09788382df39f8cf5113fe86))


### Reverts

* remove workflow_dispatch from CI workflow ([144147f](https://github.com/cmdquality/tonic-ci-github-action/commit/144147fa9a4887f8ed84a7961d5448440ebad1a6))
