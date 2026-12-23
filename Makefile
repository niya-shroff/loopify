NODE_BIN := $(HOME)/.nvm/versions/node/v14.21.3/bin
YARN := PATH="$(NODE_BIN):$$PATH" $(NODE_BIN)/yarn

.PHONY: dev build start package lint test

dev:
	$(YARN) dev

build:
	$(YARN) build

start:
	$(YARN) start

package:
	$(YARN) package

lint:
	$(YARN) lint

test:
	$(YARN) test
