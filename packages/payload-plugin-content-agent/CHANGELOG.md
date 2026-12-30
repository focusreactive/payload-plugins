## @focus-reactive/payload-plugin-content-agent [0.2.3](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-content-agent@0.2.2...@focus-reactive/payload-plugin-content-agent@0.2.3) (2026-12-30)


### Bug Fixes

* **content-agent:** count only the first definition of a reference link ([19859c6](https://github.com/focusreactive/payload-plugins/commit/19859c676b829592f2d7fd3a3b907a34c1227b0c))
* **content-agent:** keep Markdown edits to what the person asked for ([a8e33a9](https://github.com/focusreactive/payload-plugins/commit/a8e33a93ece486d73318f220e8e8a2f76665f423))
* **content-agent:** keep real links after a label and scan nested brackets fast ([ac2cf05](https://github.com/focusreactive/payload-plugins/commit/ac2cf059b1c702fe8a99359dae7f0852d5d5d9d6))
* **content-agent:** read a link address only where the address stands ([7907dba](https://github.com/focusreactive/payload-plugins/commit/7907dbaffc12f06f8f634f39d954654db8dafc55))
* **content-agent:** read and convert Markdown links, tables and code blocks ([a421a1a](https://github.com/focusreactive/payload-plugins/commit/a421a1a4737c611ecae65c8b36db2425b8bff439))
* **content-agent:** read reference links and Windows line ends in Markdown ([761b90d](https://github.com/focusreactive/payload-plugins/commit/761b90d034d9e191adf74a1b56d1221367c16f09))
* **content-agent:** resolve a link definition once for the whole field ([a89b781](https://github.com/focusreactive/payload-plugins/commit/a89b7813c66b559f2a68d9fb33f792497d64bc84))
* **content-agent:** take the address of a definition from its link node ([f433881](https://github.com/focusreactive/payload-plugins/commit/f4338817aa0473730d69be41d2f78eaedd418c9e))

## @focus-reactive/payload-plugin-content-agent [0.2.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-content-agent@0.2.1...@focus-reactive/payload-plugin-content-agent@0.2.2) (2026-12-29)


### Bug Fixes

* **content-agent:** close the CodeQL findings ([3b92f19](https://github.com/focusreactive/payload-plugins/commit/3b92f19f4073f2e09c6fdf69b15e693181be5204))

## [0.2.1](https://github.com/focusreactive/payload-plugin-content-agent/compare/v0.2.0...v0.2.1) (2026-12-28)


### Bug Fixes

* keep one day per request and count days in the zone of the person ([9179a3e](https://github.com/focusreactive/payload-plugin-content-agent/commit/9179a3e31557df89d156cfeba134af7c26d1b060))
* tell the agent which day it is ([7e8ea04](https://github.com/focusreactive/payload-plugin-content-agent/commit/7e8ea044b08345ead095816879166b2a09097249))
* write a plain day into a field ([71b19b5](https://github.com/focusreactive/payload-plugin-content-agent/commit/71b19b5a04ed3d12e40a6a7ef167db2474bea0e4))

# [0.2.0](https://github.com/focusreactive/payload-plugin-content-agent/compare/v0.1.0...v0.2.0) (2026-12-28)


### Bug Fixes

* close the gaps of the second review of the permissions ([f07d321](https://github.com/focusreactive/payload-plugin-content-agent/commit/f07d321f7d0b8efd46a289d66e9a15fd0a9ecb9e))
* delete the hidden values of a change when nothing needs them ([de70351](https://github.com/focusreactive/payload-plugin-content-agent/commit/de70351dbd23a0453bb9e97eb09cf9b1d58492cf))
* encrypt the hidden values that a discard brings back ([36eaf8d](https://github.com/focusreactive/payload-plugin-content-agent/commit/36eaf8d6c8aa96deab0be5fcb9f103b7a9137877))
* end a row write that no transport can save ([fbc4405](https://github.com/focusreactive/payload-plugin-content-agent/commit/fbc44054512298333f6c39e4f51e562669bc6edd))
* end a write that empties a field with mcpOnly ([23b387e](https://github.com/focusreactive/payload-plugin-content-agent/commit/23b387ec184fcbad36dbb2a98623c806057191e5))
* keep the prompt as it was for a person without limits ([5e1fc8c](https://github.com/focusreactive/payload-plugin-content-agent/commit/5e1fc8cde2255e6c4aab11c48acc3430cdfe109f))
* save a text in a locale that has none yet ([6c90e87](https://github.com/focusreactive/payload-plugin-content-agent/commit/6c90e87c9b4ac531b7d085de3ab8ef387be2d61e))


### Features

* run the calls of the chat as the person who chats ([e96d243](https://github.com/focusreactive/payload-plugin-content-agent/commit/e96d243dc56c441576eaebc8528e161b232aa73a))
* use the CMS permissions of the person who chats ([6980f09](https://github.com/focusreactive/payload-plugin-content-agent/commit/6980f09a91fea1a71bf0d141e631fbb2c5e11f4e))
