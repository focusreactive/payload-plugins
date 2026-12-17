## @focus-reactive/payload-plugin-json-form-builder [3.0.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-json-form-builder@3.0.1...@focus-reactive/payload-plugin-json-form-builder@3.0.2) (2026-12-16)


### Bug Fixes

* **plugins:** keep relative time labels current under React Compiler ([#405](https://github.com/focusreactive/payload-plugins/issues/405)) ([a24277f](https://github.com/focusreactive/payload-plugins/commit/a24277f0a280657318d05f56081a16ee96c3c1d2))

## @focus-reactive/payload-plugin-json-form-builder [3.0.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-json-form-builder@3.0.0...@focus-reactive/payload-plugin-json-form-builder@3.0.1) (2026-12-15)

# @focus-reactive/payload-plugin-json-form-builder [3.0.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-json-form-builder@2.2.0...@focus-reactive/payload-plugin-json-form-builder@3.0.0) (2026-12-09)


### Features

* MCP tools and agent skills for every guarded plugin ([#318](https://github.com/focusreactive/payload-plugins/issues/318)) ([d9d1151](https://github.com/focusreactive/payload-plugins/commit/d9d1151464a66a6d4855bd746e00390c9c03b143))


### BREAKING CHANGES

* over MCP a plugin capability now needs an `mcp` grant in
the access policy entry of that plugin, next to the panel gate. Without it
every MCP call for that capability is refused, including
`workflowMcpTools()` and plugin hooks reached through Payload's own
collection tools. Add `mcp: "all"` (or a gate per capability) to each
plugin entry in the policy file and pass it to the plugin.


### Dependencies

* **@focus-reactive/payload-plugin-guard:** upgraded to 1.0.0

# @focus-reactive/payload-plugin-json-form-builder [2.2.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-json-form-builder@2.1.0...@focus-reactive/payload-plugin-json-form-builder@2.2.0) (2026-12-09)


### Features

* **json-form-builder:** row sections and a color kind ([#323](https://github.com/focusreactive/payload-plugins/issues/323)) ([390e6c3](https://github.com/focusreactive/payload-plugins/commit/390e6c347569cb3a296b920ae886f0f090e0d644))

# @focus-reactive/payload-plugin-json-form-builder [2.1.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-json-form-builder@2.0.2...@focus-reactive/payload-plugin-json-form-builder@2.1.0) (2026-12-08)


### Features

* **guard,workflows,audit-log:** stricter defaults, input limits and repo security checks ([#317](https://github.com/focusreactive/payload-plugins/issues/317)) ([121406d](https://github.com/focusreactive/payload-plugins/commit/121406dd255528ca03ca4fdebfa6062c1bf4e662))


### Dependencies

* **@focus-reactive/payload-plugin-guard:** upgraded to 0.2.0

## @focus-reactive/payload-plugin-json-form-builder [2.0.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-json-form-builder@2.0.1...@focus-reactive/payload-plugin-json-form-builder@2.0.2) (2026-12-07)


### Dependencies

* **@focus-reactive/payload-plugin-guard:** upgraded to 0.1.2

## @focus-reactive/payload-plugin-json-form-builder [2.0.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-json-form-builder@2.0.0...@focus-reactive/payload-plugin-json-form-builder@2.0.1) (2026-12-04)


### Dependencies

* **@focus-reactive/payload-plugin-guard:** upgraded to 0.1.1

# @focus-reactive/payload-plugin-json-form-builder [2.0.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-json-form-builder@1.6.0...@focus-reactive/payload-plugin-json-form-builder@2.0.0) (2026-12-04)


### Bug Fixes

* check access in every plugin through one shared guard ([#295](https://github.com/focusreactive/payload-plugins/issues/295)) ([87c1a07](https://github.com/focusreactive/payload-plugins/commit/87c1a076019266027f3ccb1d49bede24a6c7b55d))


### BREAKING CHANGES

* every plugin requires an access policy built with @focus-reactive/payload-plugin-guard and Payload 3.90 or newer. The upgrade guide in each package README lists the changes.

# @focus-reactive/payload-plugin-json-form-builder [1.6.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-json-form-builder@1.5.0...@focus-reactive/payload-plugin-json-form-builder@1.6.0) (2026-10-15)


### Features

* the json form wears Payload's own group frame ([#179](https://github.com/focusreactive/payload-plugins/issues/179)) ([478b6c3](https://github.com/focusreactive/payload-plugins/commit/478b6c3e408d75ecb052b3e23c632d52a3cb1d78))

# @focus-reactive/payload-plugin-json-form-builder [1.5.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-json-form-builder@1.4.0...@focus-reactive/payload-plugin-json-form-builder@1.5.0) (2026-10-09)


### Features

* a radio kind, drawn as buttons in a row ([4814de7](https://github.com/focusreactive/payload-plugins/commit/4814de7c7b919cdcd1c48cd4738a087a9689c1c9))
* a shape follows the schema it was declared from ([a01a877](https://github.com/focusreactive/payload-plugins/commit/a01a8770e492cc1062736ea060745d9204e78bf9))
* shapes offer ready-made field sets in the palette ([3f9ccbf](https://github.com/focusreactive/payload-plugins/commit/3f9ccbfa914393ec54261f3f4bba972bad433203))

# @focus-reactive/payload-plugin-json-form-builder [1.4.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-json-form-builder@1.3.2...@focus-reactive/payload-plugin-json-form-builder@1.4.0) (2026-10-07)


### Features

* let a date node pick a time ([87a6e6e](https://github.com/focusreactive/payload-plugins/commit/87a6e6e7659dad6db2af064d3742b29992237aef))

## @focus-reactive/payload-plugin-json-form-builder [1.3.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-json-form-builder@1.3.1...@focus-reactive/payload-plugin-json-form-builder@1.3.2) (2026-10-07)


### Bug Fixes

* keep an edition's own values in every row of a shared section ([8a3ad0a](https://github.com/focusreactive/payload-plugins/commit/8a3ad0acb712165e759ab5a885859374fa5fddcc))

## @focus-reactive/payload-plugin-json-form-builder [1.3.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-json-form-builder@1.3.0...@focus-reactive/payload-plugin-json-form-builder@1.3.1) (2026-10-06)

# @focus-reactive/payload-plugin-json-form-builder [1.3.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-json-form-builder@1.2.0...@focus-reactive/payload-plugin-json-form-builder@1.3.0) (2026-10-06)


### Features

* attach a shared section from the builder's sidebar ([7d560da](https://github.com/focusreactive/payload-plugins/commit/7d560dabde4064d7da1b55343e2982963649b70f))
* follow a shared section's shape from the library ([e08481b](https://github.com/focusreactive/payload-plugins/commit/e08481b4d2b735646fd147cecc5727ef788c6463))
* pick a shared section in the form and lock its shape ([ae7da5c](https://github.com/focusreactive/payload-plugins/commit/ae7da5c999daa05179f0ee2587e2ad339f34e6ea))

# @focus-reactive/payload-plugin-json-form-builder [1.2.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-json-form-builder@1.1.1...@focus-reactive/payload-plugin-json-form-builder@1.2.0) (2026-10-05)


### Features

* read an upload node as its media document ([0263c71](https://github.com/focusreactive/payload-plugins/commit/0263c71307c24b3688594fb8752dbc7a3a1daea5))

## @focus-reactive/payload-plugin-json-form-builder [1.1.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-json-form-builder@1.1.0...@focus-reactive/payload-plugin-json-form-builder@1.1.1) (2026-10-05)


### Bug Fixes

* give a list section its drag handle ([e30a942](https://github.com/focusreactive/payload-plugins/commit/e30a9426d753d39db128a458965f207fc982d0f1))

# @focus-reactive/payload-plugin-json-form-builder [1.1.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-json-form-builder@1.0.4...@focus-reactive/payload-plugin-json-form-builder@1.1.0) (2026-10-05)


### Features

* give the json form builder a global of its own ([3732710](https://github.com/focusreactive/payload-plugins/commit/3732710fef68aa55a16f0379a7f9b4536fa1d0de))

## @focus-reactive/payload-plugin-json-form-builder [1.0.4](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-json-form-builder@1.0.3...@focus-reactive/payload-plugin-json-form-builder@1.0.4) (2026-10-05)


### Bug Fixes

* put the anchor in a global when there is one ([4aab990](https://github.com/focusreactive/payload-plugins/commit/4aab9902e2687cb158f4533170c864e92fa6ecbe))

## @focus-reactive/payload-plugin-json-form-builder [1.0.3](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-json-form-builder@1.0.2...@focus-reactive/payload-plugin-json-form-builder@1.0.3) (2026-10-05)


### Bug Fixes

* prefix a collection's schema path the way payload reads it ([6d8bbff](https://github.com/focusreactive/payload-plugins/commit/6d8bbff080ccf060c14be7c64da6bea80538120c))

## @focus-reactive/payload-plugin-json-form-builder [1.0.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-json-form-builder@1.0.1...@focus-reactive/payload-plugin-json-form-builder@1.0.2) (2026-10-05)


### Bug Fixes

* let json without field types through ([9099382](https://github.com/focusreactive/payload-plugins/commit/9099382cbba756eaf1af3576729e51f83c53f8a5))

## @focus-reactive/payload-plugin-json-form-builder [1.0.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-json-form-builder@1.0.0...@focus-reactive/payload-plugin-json-form-builder@1.0.1) (2026-10-05)
