NODE_BIN := $(HOME)/.nvm/versions/node/v14.21.3/bin
export PATH := $(NODE_BIN):$(PATH)

.PHONY: dev build start package lint test

dev:
	yarn dev

build:
	yarn build

start:
	yarn start

package:
	yarn package

lint:
	yarn lint

test:
	yarn test
