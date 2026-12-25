# cinc-console developer tasks.
# Run `make help` for a list.

IMAGE ?= ghcr.io/cinc-project/cinc-console
TAG ?= dev
CHART := deploy/helm/cinc-console

.DEFAULT_GOAL := help

.PHONY: help
help: ## Show this help
	@grep -hE '^[a-zA-Z0-9_-]+:.*?## ' $(MAKEFILE_LIST) \
		| awk 'BEGIN{FS=":.*?## "}{printf "  \033[1m%-14s\033[0m %s\n", $$1, $$2}'

.PHONY: install
install: ## Install dependencies
	pnpm install

.PHONY: dev
dev: ## Run the dev server (http://localhost:3000)
	pnpm dev

.PHONY: test
test: ## Run unit tests
	pnpm test

.PHONY: e2e
e2e: ## Run Playwright e2e tests against a throwaway cinc-server-ng
	bash scripts/e2e.sh

.PHONY: lint
lint: ## Run eslint
	pnpm lint

.PHONY: build
build: ## Production build
	pnpm build

.PHONY: check
check: test lint build ## Run tests, lint, and build (CI parity)

COMMA := ,

.PHONY: docker-build
docker-build: ## Build the container image ($(IMAGE):$(TAG)); passes .npmrc as a build secret if present
	docker build $(if $(wildcard .npmrc),--secret id=npmrc$(COMMA)src=.npmrc) -t $(IMAGE):$(TAG) .

# Built for this machine's architecture unless PKG_ARCH says otherwise.
PKG_ARCH ?= $(if $(filter arm64 aarch64,$(shell uname -m)),arm64,amd64)
PKG_VERSION = $(shell sed -n 's/^  "version": "\(.*\)",/\1/p' package.json)
NFPM ?= go run github.com/goreleaser/nfpm/v2/cmd/nfpm@v2.49.2

.PHONY: packages
packages: ## Build the .deb and .rpm into dist/ (needs Docker and Go)
	rm -rf dist
	docker build $(if $(wildcard .npmrc),--secret id=npmrc$(COMMA)src=.npmrc) --platform linux/$(PKG_ARCH) \
		--target package --output type=local,dest=dist/root .
	set -e; for format in deb rpm; do \
		PKG_VERSION="$(PKG_VERSION)" PKG_ARCH="$(PKG_ARCH)" PKG_ROOT=dist/root \
			$(NFPM) package --config packaging/nfpm.yaml --packager $$format \
			--target "dist/cinc-console_v$(PKG_VERSION)_linux_$(PKG_ARCH).$$format"; \
	done
	rm -rf dist/root

.PHONY: test-package
test-package: ## Install a package beside the server's and log in (PKG=dist/<file>.deb IMAGE=debian:13)
	packaging/test.sh "$(PKG)" "$(IMAGE)"

.PHONY: smoke
smoke: ## Build the image and verify /api/healthz
	bash scripts/smoke.sh

.PHONY: helm-lint
helm-lint: ## Lint the Helm chart
	helm lint $(CHART) --set cincServerUrl=https://chef.example.com --set webuiKey=DUMMY

.PHONY: helm-template
helm-template: ## Render the Helm chart
	helm template c $(CHART) --set cincServerUrl=https://chef.example.com --set webuiKey=DUMMY

.PHONY: release-pr
release-pr: ## Open a release PR (VERSION=0.5.0); merging it cuts the release
	@test -n "$(VERSION)" || { echo "usage: make release-pr VERSION=0.5.0"; exit 2; }
	gh workflow run release-pr.yml -f version=$(VERSION)

.PHONY: version-check
version-check: ## Verify version references agree (VERSION=0.5.0)
	@test -n "$(VERSION)" || { echo "usage: make version-check VERSION=0.5.0"; exit 2; }
	node scripts/set-version.mjs --check $(VERSION)

.PHONY: clean
clean: ## Remove build artifacts
	rm -rf .next node_modules/.cache
