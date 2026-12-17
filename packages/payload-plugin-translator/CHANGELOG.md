## @focus-reactive/payload-plugin-translator [2.1.4](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@2.1.3...@focus-reactive/payload-plugin-translator@2.1.4) (2026-12-17)


### Bug Fixes

* **translator:** draw every run state with one dot mark ([8a724ca](https://github.com/focusreactive/payload-plugins/commit/8a724caee3705da19eac126fca8045536185ff77))
* **translator:** draw the admin icons from one Lucide set ([cfff8fd](https://github.com/focusreactive/payload-plugins/commit/cfff8fd7d6ce699a31e522490b3896ff69da7879))
* **translator:** keep the bulk panel list and show each row's run state ([306e5ba](https://github.com/focusreactive/payload-plugins/commit/306e5ba57471351db20495e19931fe011da0e282))
* **translator:** show a spinner on every busy admin button ([c397415](https://github.com/focusreactive/payload-plugins/commit/c3974153f47250ccb08978aa983fe3001e4f73fc))
* **translator:** show every admin hint in one tooltip style ([b268e09](https://github.com/focusreactive/payload-plugins/commit/b268e09c3341487d2a546fc9db09867e945bddb5))
* **translator:** show the run marks in the bulk panel header ([c519bcf](https://github.com/focusreactive/payload-plugins/commit/c519bcfa81eb9e629c01bf52a8f42295e3805fc9))
* **translator:** show the run status strip above the collection list ([dcabaab](https://github.com/focusreactive/payload-plugins/commit/dcabaabc577199256c8fac3288e46f874edaab4e))

## @focus-reactive/payload-plugin-translator [2.1.3](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@2.1.2...@focus-reactive/payload-plugin-translator@2.1.3) (2026-12-16)


### Bug Fixes

* **plugins:** keep relative time labels current under React Compiler ([#405](https://github.com/focusreactive/payload-plugins/issues/405)) ([a24277f](https://github.com/focusreactive/payload-plugins/commit/a24277f0a280657318d05f56081a16ee96c3c1d2))

## @focus-reactive/payload-plugin-translator [2.1.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@2.1.1...@focus-reactive/payload-plugin-translator@2.1.2) (2026-12-15)


### Bug Fixes

* **translator:** failure texts tell an editor what happened and what to do ([d56afbb](https://github.com/focusreactive/payload-plugins/commit/d56afbb1c25825894969627b3312b8b82309fe54))
* **translator:** name rate limits, server errors and timeouts of a provider ([0e3e9c1](https://github.com/focusreactive/payload-plugins/commit/0e3e9c124535ed92a391bed820701acfe9af12f3))
* **translator:** name the failure chain in the failure log line ([c905402](https://github.com/focusreactive/payload-plugins/commit/c9054026cf5de4b6a1972c756fcf1f9c5cee3a1c))
* **translator:** store the failure reason of a run and log it once ([1bdd6e6](https://github.com/focusreactive/payload-plugins/commit/1bdd6e6ab051af67ff7dee018265bfbe29ac9a29))

## @focus-reactive/payload-plugin-translator [2.1.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@2.1.0...@focus-reactive/payload-plugin-translator@2.1.1) (2026-12-15)

# @focus-reactive/payload-plugin-translator [2.1.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@2.0.3...@focus-reactive/payload-plugin-translator@2.1.0) (2026-12-15)


### Features

* **translator:** add oneAtATime option to run one translation per queue ([b7ebd8b](https://github.com/focusreactive/payload-plugins/commit/b7ebd8b0d9165e8cd55f0889bbb7689c208f7169))

## @focus-reactive/payload-plugin-translator [2.0.3](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@2.0.2...@focus-reactive/payload-plugin-translator@2.0.3) (2026-12-14)


### Bug Fixes

* **translator:** an Escape in a Payload modal no longer closes the tucked bulk panel ([d4793be](https://github.com/focusreactive/payload-plugins/commit/d4793bee938b77e371e18a112bffa80fa9e9dd17))
* **translator:** let a tucked bulk panel close from its strip and on Escape ([97d59fa](https://github.com/focusreactive/payload-plugins/commit/97d59fa92904d910dc50f2e989897722b70c9346))
* **translator:** plainer drift tags, an info icon for help, and a toggle that closes the bulk panel ([3c42643](https://github.com/focusreactive/payload-plugins/commit/3c4264372a72aae773a839ef03b467acb74c4e88))

## @focus-reactive/payload-plugin-translator [2.0.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@2.0.1...@focus-reactive/payload-plugin-translator@2.0.2) (2026-12-14)


### Bug Fixes

* **translator:** leave an up-to-date locale out of a bulk run ([2d48265](https://github.com/focusreactive/payload-plugins/commit/2d48265167f16d470b1f84b722cb12e03ff15c15))

## @focus-reactive/payload-plugin-translator [2.0.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@2.0.0...@focus-reactive/payload-plugin-translator@2.0.1) (2026-12-11)


### Bug Fixes

* **translator:** ask the saver's rights before auto-translate queues a run ([cf5bf78](https://github.com/focusreactive/payload-plugins/commit/cf5bf788974d44ffc8549596807c71cd433b3c55))

# @focus-reactive/payload-plugin-translator [2.0.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@1.0.1...@focus-reactive/payload-plugin-translator@2.0.0) (2026-12-11)


* feat!: a locale a run never attempted is not reported as failed ([53cf160](https://github.com/focusreactive/payload-plugins/commit/53cf1607e7e7192cb665e0b081ad7b5ae3abb4f7))
* feat!: a provider's failure reaches a person as a reason, not one generic sentence ([5ce4d40](https://github.com/focusreactive/payload-plugins/commit/5ce4d40227c391cdd82efbac6eeef17b8e67d5cf))
* feat!: a request names the fields to translate, not a strategy ([a13052d](https://github.com/focusreactive/payload-plugins/commit/a13052d8a5a5cbc91baaed1458b891ac7678b360))
* feat!: a runner must be able to place its own handles ([93dfeb8](https://github.com/focusreactive/payload-plugins/commit/93dfeb882e51f32a8f375827d0b505c7384f130b))
* feat!: auto-translate loses the strategy option ([1fa6e5d](https://github.com/focusreactive/payload-plugins/commit/1fa6e5d2d61a992101b10010c747588db6f1b2fa))
* feat!: every provider receives rich text by container ([082d177](https://github.com/focusreactive/payload-plugins/commit/082d17703a10108a812f74c26117937309f49895))
* feat!: provenance becomes an ordinary module on a run seam ([17f9c16](https://github.com/focusreactive/payload-plugins/commit/17f9c1623953abbe05d0a9acdb0c224c6dc1d30e)), closes [#198](https://github.com/focusreactive/payload-plugins/issues/198)
* feat!: the deprecated provider surface leaves with the major ([6179d08](https://github.com/focusreactive/payload-plugins/commit/6179d0867b55ff8e00f079bb7524fee70cf7ae3f))
* feat!: the document's translations open in a side panel driven by its state ([5452bdf](https://github.com/focusreactive/payload-plugins/commit/5452bdf727d3e923bef269bca144c51235f079ab))
* feat!: the old admin is swept away, and targetSelection with it ([a936864](https://github.com/focusreactive/payload-plugins/commit/a9368640991b8f3fad9401ea9824574b87dd848c))
* feat!: the OpenAI adapter asks a model, and takes the request body whole ([c21256d](https://github.com/focusreactive/payload-plugins/commit/c21256d75bd9d90e8c7fedd7cd2fc45010bf8208))
* feat!: the port carries segments, and a value may fail on its own ([9e741ac](https://github.com/focusreactive/payload-plugins/commit/9e741ac8fcf1751fb8fcb0709eb65c6ef16ceda4))
* feat!: the provider port takes one request, and failure is thrown ([fd2724a](https://github.com/focusreactive/payload-plugins/commit/fd2724af9729b67a788c4aa2066a46c284055c86))
* feat!: the queue takes only work the rules were asked about ([8d6b18b](https://github.com/focusreactive/payload-plugins/commit/8d6b18bdc50b2973e247240d3a14509ec74ecc82))
* feat(translator)!: a host grants four named capabilities, not one guard ([56f4ed4](https://github.com/focusreactive/payload-plugins/commit/56f4ed41f8d3a4bdde3a500910d590c95776ab33))
* feat(translator)!: bound what a request may ask, and move the prefix ([128f6ae](https://github.com/focusreactive/payload-plugins/commit/128f6ae03dbbfabace590464e7472da7694dc913))
* feat(translator)!: two rights the host wrote and nothing read ([db232ca](https://github.com/focusreactive/payload-plugins/commit/db232ca207810f1abe701273b4e4f14be1bbf4fd))


### Bug Fixes

* a read that names no reader no longer compiles, and the error wrapper drops its cast ([2baa4e4](https://github.com/focusreactive/payload-plugins/commit/2baa4e4c8bfc16ecf6e4242319f21a2c3c6a7d5f))
* an actor the project cannot name is refused before anything is asked ([40bd9ce](https://github.com/focusreactive/payload-plugins/commit/40bd9ce589a4ca117a9c80e46b5f696e4014f77b))
* configuring a field twice no longer undoes the first call ([a6f8163](https://github.com/focusreactive/payload-plugins/commit/a6f816357e301e61cb2e726af84520644cab3bcf))
* the change gate and the stored hash measure the same content ([5fff038](https://github.com/focusreactive/payload-plugins/commit/5fff0383c40aa60a3fc623bb614de4c24bbda0ba))
* the rules are asked about a document, not about one of its languages ([4b00f6e](https://github.com/focusreactive/payload-plugins/commit/4b00f6e7f76384c4838917b1709ca47075c9fca7))
* **translator:** a field not marked localized is left alone everywhere ([425276d](https://github.com/focusreactive/payload-plugins/commit/425276ddb397eeba76731dad028362b835949b45))
* **translator:** a locale shows the same run in the panel and the list ([d14ac8b](https://github.com/focusreactive/payload-plugins/commit/d14ac8bf2359de27755420d5099dc318e26fa8ca))
* **translator:** a locale stands against the source it was translated from ([473edd0](https://github.com/focusreactive/payload-plugins/commit/473edd0e17c5677ad095cc17ade28d105d1f936e))
* **translator:** a right is answered for a panel session, and a sweep is counted ([55a1e4a](https://github.com/focusreactive/payload-plugins/commit/55a1e4a39ed1790e51a2984d7df37443f6878a3b))
* **translator:** a row with no news says so ([84e0ee9](https://github.com/focusreactive/payload-plugins/commit/84e0ee9804887cea1de28990a3475c1b4bdc0223))
* **translator:** a run always ends, and its ending names what happened ([b2b161f](https://github.com/focusreactive/payload-plugins/commit/b2b161f24f599441ac9dcb8a8b479daa352ff1c4))
* **translator:** a run that never started says so too ([692cac6](https://github.com/focusreactive/payload-plugins/commit/692cac6ef98ec33eddf5c9189dc30e28900776a2))
* **translator:** a translation that landed is not bought again ([d43c69a](https://github.com/focusreactive/payload-plugins/commit/d43c69aff32c809ed38eac51a470bd62541396ea))
* **translator:** a value Payload stores once for every locale is not translated ([daa0464](https://github.com/focusreactive/payload-plugins/commit/daa0464705ba384e9c1fe40623d90bbbf1433478))
* **translator:** auto-translate compares against the last publish ([c47c6a5](https://github.com/focusreactive/payload-plugins/commit/c47c6a5e2d4484fbff76f72665bf1b378d334abf))
* **translator:** cancelling a whole collection asks for the bulk right ([7887b3b](https://github.com/focusreactive/payload-plugins/commit/7887b3baf16ebf58e702561d0be4bd76d3084dc0))
* **translator:** cancelling closes the run record, not just the queue ([9faa11b](https://github.com/focusreactive/payload-plugins/commit/9faa11b725eb5dfc7bb6f395d166afe619291e18))
* **translator:** depend on zod 4 to leave the memory-exhaustion advisory behind ([0230d7f](https://github.com/focusreactive/payload-plugins/commit/0230d7f5bea06fab030073969c153fa8d012b337))
* **translator:** draw only the admin controls the user may use ([d607cc0](https://github.com/focusreactive/payload-plugins/commit/d607cc03de6294960c05085f8d8f5baaa38a68cd))
* **translator:** emptiness is decided from the values, not from a query ([b3c6ec6](https://github.com/focusreactive/payload-plugins/commit/b3c6ec6411e9810a6fe3914908991716c46c927e))
* **translator:** judge every translation against the current original ([8eb7b15](https://github.com/focusreactive/payload-plugins/commit/8eb7b155a118f666ddd185489068dfc60d887ccd))
* **translator:** keep path and mark parsing linear on hostile input ([eb0e704](https://github.com/focusreactive/payload-plugins/commit/eb0e704b52bffd2ca62bead03d7c12f4fd0d2647))
* **translator:** one question decides what the queue adapter registered ([cc1fcfd](https://github.com/focusreactive/payload-plugins/commit/cc1fcfdf09e5d8f400193b0e034ef9fd95e42959))
* **translator:** record the leaf a run sent and never got back ([69f1bda](https://github.com/focusreactive/payload-plugins/commit/69f1bda205165fa75552e0b8db3306d7c2f96739)), closes [#197](https://github.com/focusreactive/payload-plugins/issues/197)
* **translator:** refresh the rights when the signed-in user differs ([c015a3c](https://github.com/focusreactive/payload-plugins/commit/c015a3caafa3321a0d6a2a87fcabaca0f648f035))
* **translator:** the answers for blocks that don't match fit one line ([b7e72fe](https://github.com/focusreactive/payload-plugins/commit/b7e72fe2c598239a2a297815e60e26e56ad030fc))
* **translator:** the merged field-route tests name the text limit ([eb2f6aa](https://github.com/focusreactive/payload-plugins/commit/eb2f6aa112dca2610776803d92006faff54e0c08))
* **translator:** the panel translates from the project default, auto-translate from its own source ([1abacaa](https://github.com/focusreactive/payload-plugins/commit/1abacaa4197103decfcac789006655161ea97f9f))
* **translator:** the receipt stops guessing who wrote the target text ([d0bc719](https://github.com/focusreactive/payload-plugins/commit/d0bc719b6c6f36d412b88727a0b84e2d585b3ba0)), closes [#198](https://github.com/focusreactive/payload-plugins/issues/198)
* **translator:** the run's Cancel follows the cancel route's rule ([7ada736](https://github.com/focusreactive/payload-plugins/commit/7ada736aeb40221816b53b3319cee7259bcd3e1c))
* **translator:** the shared barrel stops naming what is not exported ([918eece](https://github.com/focusreactive/payload-plugins/commit/918eece263678dbd7bc60912db3471c367a666a7))
* **translator:** warn once about a block in rich text the plugin was not given ([581d9b1](https://github.com/focusreactive/payload-plugins/commit/581d9b1d52cc7defdb1d0a0b3d1cad8f9f30a3eb))
* what the branch review found across the admin steps ([034426b](https://github.com/focusreactive/payload-plugins/commit/034426b085074d3fd2ac27f56994201f1b7e7465))


### Code Refactoring

* a language describes a position, the plugin writes the address ([75c860d](https://github.com/focusreactive/payload-plugins/commit/75c860d71ba93b445618405d5df6ec0a6d3388c3))
* **translator:** address a document by its kind, collection or global ([6acfc54](https://github.com/focusreactive/payload-plugins/commit/6acfc54fbe4e7baafb610553ff31985feb0977bb))
* **translator:** lay out the public surface in three entry points ([33c47df](https://github.com/focusreactive/payload-plugins/commit/33c47df88eb31070d5f113561c999fdb1d30ea65))
* **translator:** move three rights to documentTranslation({ access }) ([009502b](https://github.com/focusreactive/payload-plugins/commit/009502b73103b25c0e51a4617e1364da3cf04b6b))


### Features

* a chain module can no longer write the document being translated ([ab0cf12](https://github.com/focusreactive/payload-plugins/commit/ab0cf1256618b7351c7de6dab52314543adca6e0))
* a job is resolved to its document before anyone may touch it ([d15b0d5](https://github.com/focusreactive/payload-plugins/commit/d15b0d5ea47b187c330e52bdb7142a06a2fb7ad5))
* a stub module serves the 1.0 admin from memory ([193f857](https://github.com/focusreactive/payload-plugins/commit/193f85732290e9200f5360a174ac9947ed3e95e9))
* a Translations column in the collection list, and a bulk panel on its selection ([75ae1a2](https://github.com/focusreactive/payload-plugins/commit/75ae1a2e66c3238c39c474f682e10939778f20a2))
* an actor we cannot name stops being read as no actor ([53d3d08](https://github.com/focusreactive/payload-plugins/commit/53d3d08148da04e819131f98c880d091dea31114))
* block definitions can be handed to the plugin for rich-text embeds ([9599484](https://github.com/focusreactive/payload-plugins/commit/9599484ece69c0d5c572ac374418b33c28304160))
* enqueue asks whether the caller may change each document ([442d480](https://github.com/focusreactive/payload-plugins/commit/442d4802bd86cf129e2cb1fac7254f239568347a))
* hooks read a document's and a page's translation state ([d0a06ac](https://github.com/focusreactive/payload-plugins/commit/d0a06ac7de4be1648a2632d0f7f476219718b4a8))
* provenance answers the drift rule and keeps unsent claims ([7195218](https://github.com/focusreactive/payload-plugins/commit/7195218ac60b8e4b273e86ed1c398330453529ed))
* text inside a block embedded in a rich text is translated ([5978a22](https://github.com/focusreactive/payload-plugins/commit/5978a2256d5f5a6b457e613e4bdee230a1979a89))
* the admin and the server share one description of what crosses between them ([bcd90d1](https://github.com/focusreactive/payload-plugins/commit/bcd90d1d81f5c6d921ab9436faf02b8d81d1b757))
* the admin client's layers are enforced, not just named ([f812594](https://github.com/focusreactive/payload-plugins/commit/f812594fe5a88f4df89fdd205630ca36103fe1cc))
* the admin forms stop asking for a strategy ([1fc96d4](https://github.com/focusreactive/payload-plugins/commit/1fc96d42eed57cc3eddc9afb6713cd5fcc1054cf))
* the admin is told which actions this installation can serve ([b673515](https://github.com/focusreactive/payload-plugins/commit/b6735155e8a453d1e3de1b3b4b18c34854a55d6e))
* the admin provider builds the repository, and actions refresh on settle ([ef039f1](https://github.com/focusreactive/payload-plugins/commit/ef039f15c85ce074084c40f0eb0fc6a47f1ed2f4))
* the admin reads and acts through one repository contract, proven red first ([823b0a9](https://github.com/focusreactive/payload-plugins/commit/823b0a9cb6bf6140a336b28c1039225001861c5b))
* the admin talks to the plugin's endpoints through an HTTP repository ([fdfa887](https://github.com/focusreactive/payload-plugins/commit/fdfa8876dc0b6176a51518c43ec14420e6e3bcca))
* the conformance suite ships, so a runner author can run it ([7904a46](https://github.com/focusreactive/payload-plugins/commit/7904a46d0105d81ccdbac6b570ed7a917b3fd6f3))
* the field control translates in place, with its states inline ([6294a8c](https://github.com/focusreactive/payload-plugins/commit/6294a8cb48b11fdd17271c9f40a48ba68542b080))
* the guard is asked what the caller wants to do ([1d9fd55](https://github.com/focusreactive/payload-plugins/commit/1d9fd556e76d4e7bf6e445fb9cd38d18ee189089))
* the pipeline is handed the leaves to translate ([1a143e7](https://github.com/focusreactive/payload-plugins/commit/1a143e71cc6327459d005156bef91feaf2f28aa2))
* the rich-text language cuts a container, not a text node ([7ec05b6](https://github.com/focusreactive/payload-plugins/commit/7ec05b6fbaa96d29b641eb254f3e31126e208b33))
* the run carries one list of filters and one context ([a8cbfdf](https://github.com/focusreactive/payload-plugins/commit/a8cbfdfa43579658919c418239596b379b45dea5))
* **translator:** a document larger than one call is translated in several ([ab49f06](https://github.com/focusreactive/payload-plugins/commit/ab49f0637b3ec2a5fa7d7202e87dc2faf7d60ce5))
* **translator:** a field inside a locale's own rows is translated from its paired row ([e6d89cb](https://github.com/focusreactive/payload-plugins/commit/e6d89cb95b86e5ea72a13ac6bf0a1a6acb41ff4e))
* **translator:** a field too long says so instead of failing ([ec59620](https://github.com/focusreactive/payload-plugins/commit/ec59620686f4536938f1a6cf221d216138e4359a))
* **translator:** a host can prove its declared call budget is not a lie ([3e6a036](https://github.com/focusreactive/payload-plugins/commit/3e6a036acef352d7a3582efeb08057b0a74b52af))
* **translator:** a list whose blocks are not linked to the source gets its own tag ([ed8c1a0](https://github.com/focusreactive/payload-plugins/commit/ed8c1a02364690f9b5173572c0d8cb8ef955bc04))
* **translator:** a locale's checkbox is the parent of its fields ([44813d9](https://github.com/focusreactive/payload-plugins/commit/44813d90c88fdeda91390c3ffd69a1e574316181))
* **translator:** a locale's translate actions share one split button, and the panel explains what waits ([68bd6cd](https://github.com/focusreactive/payload-plugins/commit/68bd6cd4954888b0816ba81be4961e083638026d))
* **translator:** a per-locale row carries a hidden link to its source row ([2caf678](https://github.com/focusreactive/payload-plugins/commit/2caf67807454855420f2bd19902a3977c992faa7))
* **translator:** a provider can declare what one call will carry ([57245bd](https://github.com/focusreactive/payload-plugins/commit/57245bdba168c576898bc5ca8655906f81f05c05))
* **translator:** a run remembers how to treat per-locale lists ([ff9ee06](https://github.com/focusreactive/payload-plugins/commit/ff9ee06964c02522dfa243495abec577b42b57e9))
* **translator:** a translation finds its row by link, not by position ([7b24113](https://github.com/focusreactive/payload-plugins/commit/7b24113e770d41e2f76b747f1c61d782ee3fab50))
* **translator:** a value no call can carry says so, and the rest is written ([dea89c4](https://github.com/focusreactive/payload-plugins/commit/dea89c42b312981abd19757714e552f66f4ab2f4))
* **translator:** auto-translate a global when it is saved ([0be0679](https://github.com/focusreactive/payload-plugins/commit/0be0679a0a1c4b8f3c9e736a12fb4792a9515f9a))
* **translator:** every caller states whether its work may be divided ([ecf2547](https://github.com/focusreactive/payload-plugins/commit/ecf2547aa77c2de27bf2e78f457c0fd4856366fc))
* **translator:** every translation is made from the default locale ([9096329](https://github.com/focusreactive/payload-plugins/commit/90963296ca80996387a81ad0620072801fc54022))
* **translator:** fields name why they are behind ([f2d0c1f](https://github.com/focusreactive/payload-plugins/commit/f2d0c1f967e19a807cea82d5c0f6913bfc7c7842))
* **translator:** keeping the current translation accepts only the fields whose source changed ([4043835](https://github.com/focusreactive/payload-plugins/commit/4043835110e4efa4cdab64394ee767eb8ff889ad))
* **translator:** let the provider decide how rich text is translated ([4733046](https://github.com/focusreactive/payload-plugins/commit/47330467ecf0601a1c8666880f87ac820688d99d))
* **translator:** one bar under the panel's header starts and steers the document's run ([790e09c](https://github.com/focusreactive/payload-plugins/commit/790e09cb70c312240b0914e7219035d3baf19a0f))
* **translator:** one document, or a list, but never both ([790e45a](https://github.com/focusreactive/payload-plugins/commit/790e45a44a4ec22115fb60f627c5a3cdd2f6772b)), closes [docs/DEPRECATIONS.md#enqueue-splits-into-two-routes](https://github.com/docs/DEPRECATIONS.md/issues/enqueue-splits-into-two-routes)
* **translator:** remove the names nothing calls ([6db3ca6](https://github.com/focusreactive/payload-plugins/commit/6db3ca6e771b7269f62da07c66de9ae5141a8f46))
* **translator:** the access guard drops an action no route asks ([8e2eebd](https://github.com/focusreactive/payload-plugins/commit/8e2eebd251ecb8f8340a4877e847bb4d9974d147))
* **translator:** the admin shows each locale's own rows and asks about unlinked lists ([6351bda](https://github.com/focusreactive/payload-plugins/commit/6351bdab928f2490a4f2957312025a754f070163))
* **translator:** the admin stops naming the run ([0ebed65](https://github.com/focusreactive/payload-plugins/commit/0ebed6594d609418f692db39ce1172bc199466bd))
* **translator:** the admin stub stops being a published surface ([d09073a](https://github.com/focusreactive/payload-plugins/commit/d09073ac3561aad7cee24dfda593a4438907d4dc))
* **translator:** the bulk panel works on the list's own selection ([3eb157d](https://github.com/focusreactive/payload-plugins/commit/3eb157dfab9638a5cc215992e6aaa6df94a4280e))
* **translator:** the client surface stops being a wildcard ([b95ff6c](https://github.com/focusreactive/payload-plugins/commit/b95ff6cd38eda5b5ad2ce46f91f45e5ddb55cadd))
* **translator:** the config refuses what the plugin cannot serve ([25c6aa6](https://github.com/focusreactive/payload-plugins/commit/25c6aa6da3b66627bb6da760e37f919a0fc5048b))
* **translator:** the document panel holds at a narrow width and its small controls can be hit ([7e58e56](https://github.com/focusreactive/payload-plugins/commit/7e58e56c1163fe26c29a5f25e414b9877342c1cb))
* **translator:** the document state says what a run would ask of each locale ([e2e4d30](https://github.com/focusreactive/payload-plugins/commit/e2e4d30b432f1e31b1b4386225e63bb10e25b0f3))
* **translator:** the host's config becomes the plugin's own rules ([0f64c92](https://github.com/focusreactive/payload-plugins/commit/0f64c9258d3211e8bef702c0de3999fa2555aacf))
* **translator:** the job row carries only a pointer ([a8c66cd](https://github.com/focusreactive/payload-plugins/commit/a8c66cd5f22c74f9c89ad21d3bdb57056e362f45))
* **translator:** the list's Cancel stops what is ticked, or the view after it names the count ([dc06de5](https://github.com/focusreactive/payload-plugins/commit/dc06de5ce32a5f9738dfcaca90e09c4ba6957558))
* **translator:** the OpenAI adapter ships a call budget, and stale prose stops saying a request is indivisible ([0e028f4](https://github.com/focusreactive/payload-plugins/commit/0e028f45c6f304a47198980d4bd0b2fa3c77d6fc))
* **translator:** the panel and field control share one set of parts ([231270a](https://github.com/focusreactive/payload-plugins/commit/231270acb3dfbbc60e0f60c78b79ec61ec5e293e))
* **translator:** the state reads answer from the host's own data ([921ebe5](https://github.com/focusreactive/payload-plugins/commit/921ebe58ebedeb4a14b9448c00effd1610bff10a))
* **translator:** translate a global from a panel in its edit view ([a06cf18](https://github.com/focusreactive/payload-plugins/commit/a06cf18bffa0676131751924387c473d0f1220b0)), closes [docs/DEPRECATIONS.md#reserved-first-segment-global](https://github.com/docs/DEPRECATIONS.md/issues/reserved-first-segment-global)
* **translator:** translate one field of a global from its control ([49f02d4](https://github.com/focusreactive/payload-plugins/commit/49f02d4192933ade5247946476b8f82f6b1f6b5d))
* two routes ask before they read or spend ([7773aa3](https://github.com/focusreactive/payload-plugins/commit/7773aa3806a2590263ef90618e1745407eea636f))


### BREAKING CHANGES

* **translator:** `global` is reserved as the first path segment of a
route. A host-written module named `global` makes the plugin stop at
start-up and name the module; rename it. `/run` on a document the caller
cannot read now answers 404 instead of 403. See
* **translator:** TranslationTask, AuthorisedWork, RunAssignment,
EnqueueAssignment.work, SystemPromptContext.document and
TranslationRequest.document carry a DocumentAddress instead of
collection and id (collectionSlug and collectionId on the work). A host
that reads these fields stops compiling until it narrows on `kind`, for
example `if (task.kind === "collection") task.collection`. A custom
runner reads `work.document`. Migration for each type is in
packages/payload-plugin-translator/docs/DEPRECATIONS.md.
* **translator:** published names moved or were removed. To migrate:
- Import canEncodeSegments, decodeSegments, encodeSegments and the
  provider types from `@focus-reactive/payload-plugin-translator/provider`,
  and the runner types from
  `@focus-reactive/payload-plugin-translator/runner`.
- Stop importing the eleven removed names listed above; tell provider
  failures apart by their `code`, not by class.
- Remove `jobsCollection` from createPayloadJobsRunner options; the
  runner always uses `payload-jobs`.
- Rename `sourceLang` and `targetLang` to `sourceLng` and `targetLng`
  in SystemPromptContext.
- A TranslationTask must now set `handle`.
- A runner reads only the four fields of AuthorisedWork and forwards
  the work it was given; it no longer sees lists, filters or the
  requester. RunnerCapabilities fields may be left out, and a missing
  field means no.
- assertTaskRunnerContract takes the provider in place of the
  `capabilities` argument and reads provider.capabilities.
* **translator:** `translatorPlugin({ access })` takes only
`{ translate }`, and `documentTranslation()` requires
`{ access: { translateInBulk, publish, manageJobs } }`, each a
TranslatorGate with no default. A host that calls
`documentTranslation()` without it fails to compile, or, in plain
JavaScript, stops at startup with a message naming
`documentTranslation({ access })`. To migrate, keep `translate` where
it is and move the other three to the factory. Passing one four-key
object to both places also works.
* the routes answer under `/api/translator/...` instead
of `/api/translate/...`, so a host that proxies or allow-lists these
paths, or that set no `basePath`, must follow. A request naming more
than 500 documents is refused; a host that queued more in one call must
raise `maxDocumentsPerRequest`.
* `access` must now be reachable by three more units, which
the plugin wires itself. A host that builds the route factories directly
passes the same record it already passes.

KNOWN LIMIT: `publish` is asked when work is queued and not re-asked when
it runs, so a right revoked while work waits in the queue does not stop
it. What still holds is that the recorded requester must be able to write
that locale, or nothing is written. Auto-translate decides publication on
its own and asks nothing: the editor's save is what authorises that work.
* `AccessGuard`, `AccessGuardRequest`, `AnyAccessGuard` and
`TranslatorAction` are no longer exported. `access` takes
`{ translate, translateInBulk, publish, manageJobs }`, each a function of
`{ req, channel }`, in place of `{ check({ req, action }) }`. A project
keeping its plugins' rights in one access policy can pass that plugin's
entry unchanged.
* **translator:** POST {basePath}/field no longer answers 413 for an oversized
field. It answers 200 with status "noop" and reason "too-long".
* **translator:** `cancel-by-collection` is removed from
`TranslatorAction`. An access guard that names it stops compiling;
drop that case. Nothing dispatched it, so no request is answered
differently.
* **translator:** `sourceLocale` is removed from `withAutoTranslate`.
A collection whose `sourceLocale` names another locale than
`localization.defaultLocale` refuses to start; one naming the default
starts with a warning. `source_lng` is removed from
`POST {basePath}/enqueue` and `/enqueue-list`: sent at any value, it
is refused with 400. On `/field`, when sent, it must be the default
locale or the request is refused with 400. The admin no longer offers
a choice of source. To migrate, remove `sourceLocale` and stop sending
`source_lng` to the enqueue routes; a project that translated from
another locale makes that locale its `localization.defaultLocale`.
* **translator:** any deep import under
`@focus-reactive/payload-plugin-translator/client/` other than the four
component paths now fails with `ERR_PACKAGE_PATH_NOT_EXPORTED`. Nothing
under there was documented; it was reachable only because the pattern
reached everything. The four that remain are
`client/app/cache/CacheProvider`,
`client/widgets/translate-document/ui/TranslateDocument.server`,
`client/widgets/bulk-translation-dashboard/ui/BulkTranslationDashboard.server`
and `client/widgets/translate-field-control/ui/TranslateFieldControl`.
* **translator:** `POST {basePath}/enqueue` now accepts exactly one
document, and the two sizes of request are two routes.
1. A caller naming several documents there is refused with 400. Send
   them to `POST {basePath}/enqueue-list`.
2. `select_all` is refused by `/enqueue` at any value, `false` included,
   which the old route accepted. A request for a whole collection goes
   to the list route. Dropping the key instead would have answered
   success for a run over the one document `collection_id` carried.
3. An access guard that answers by an explicit list of action names
   refuses `/enqueue-list` until it adds `enqueue-list` to that list.
   The refusal is a 403, which in the admin looks like bulk translation
   quietly doing nothing. Guards answering a predicate are unaffected.
The list route takes rule filters only: `{ kind: "rule", name }` is a
question the server answers per document, while
`{ kind: "leaves", addresses }` names the one document it was read from.
Clients of the package: `EnqueueRequest` is replaced by
`EnqueueDocumentRequest` and `EnqueueListRequest`, and the admin
repository's `enqueue` by `enqueueDocument` and `enqueueList`.

Refs: docs/plans/2026-11-25-one-document-or-a-list.task.md,
* **translator:** the `@focus-reactive/payload-plugin-translator/stub` entry point
is removed. It served an in-memory fake for developing against the plugin's
admin and was never documented. Nothing replaces it.
* **translator:** a project that sets `versions.drafts.localizeStatus` on a
collection passed to the translator, together with `experimental.localizeStatus`
at the root, no longer starts. Turn the setting off for that collection, or stop
passing the collection to the translator. A collection whose auto-translate
targets are all unknown to the project no longer starts either; give it a target
the project declares, or drop `withAutoTranslate` from it.
* **translator:** `DELETE {basePath}/cancel` no longer accepts `{ ids }`;
it takes `{ collection_slug, collection_id, select_all? }`.
`DELETE {basePath}/cancel-by-collection/:collection_slug` is removed --
send `select_all: true` to `/cancel` instead. `POST {basePath}/run/:id`
is now `POST {basePath}/run/:collection_slug/:collection_id`. The status
payloads no longer carry the run's `id`. The `cancel-by-collection`
action stays in `TranslatorAction` so existing guards keep working.
* **translator:** a translation job queued before 1.0 will not run after
upgrading. Let the queue drain before upgrading to 1.0. Such a job is
logged against its job id and skipped; it is not retried, and nothing is
translated for it.
* the `targetSelection` option and the `TargetSelectionMode`
type are removed — the document panel acts per locale and the collection
panel always offers locales as checkboxes.
* manual translations are always saved as drafts — the
"publish after translation" checkbox is gone from the document panel; the
popover form and its target-selection control are replaced by the panel.
* `PathSegment` is now `unknown` rather than `string | number`. It reaches the
published declarations through `TranslationModule` → `ConfigTimeContext` → `LanguageTable`, so
anyone reading address tokens along that chain must narrow before use.
* a rich text holding an embedded block hashes differently and reads out of
date once, because its embedded text was never translated and the receipt never said so. A
rich text whose only text sits inside such a block gains a fingerprint entry it never had. A
field with nothing embedded in it is unchanged.
* `onFailed` no longer fires for a locale a run never attempted;
`onAbandoned` fires instead. A host counting closed locales through `onFailed`
keeps compiling and will see fewer calls.
* `openAIComplete` is now `askOpenAI`, `CompletionFn` is
`AskModel`, `CompletionRequest` is `ModelRequest`, and `OpenAISamplingParams` is
replaced by `OpenAIParams`, which carries the model alongside the sampling
fields. `openAIComplete({ client, model, sampling })` becomes
`askOpenAI({ client, params })`.
* `createOpenAIProvider`, `OpenAITranslationProvider`,
`OpenAIProviderConfig` and `loadOpenAIClient` are removed. Build a provider with
`createTranslationProvider` over `openAIComplete` and a client you construct
yourself. A positional language argument is no longer accepted. `sourceLng` must
name a language; `''` no longer means auto-detect.
* a provider failure that reaches a host through the pipeline is
now a `TranslationFailed` carrying the same `code`, not the provider's own error
class. `error instanceof TranslationProviderError` no longer matches it; the typed
error travels on `cause`.
* a provider no longer receives and returns plain strings. `TranslatableValue`
arrives as `{ kind: "text" }` or `{ kind: "segments" }` and must be answered in the same kind;
`TranslationInput` is `Readonly` and the stage hands over a copy. `ValueFailureCode` lets one value
fail without failing the call. The `experimental.dryRun` option is removed. A provider that returned
a marked string can keep doing so with the exported `encodeSegments`, `decodeSegments`,
`canEncodeSegments` and `inlineMarksInstruction`.
* `TranslationProvider.capabilities` and `TranslationProviderConfig.capabilities` are
removed. A provider now receives every formatted paragraph as one marked string and must return each
mark exactly once; a reply that does not is left in the source language and logged. Step 4 of the
same release gives a provider without a language model a way to translate the pieces on its own.
* a custom `TranslationProvider` implements `translate(input, request)` and reads
the languages from `request.sourceLng` / `request.targetLng`. Returning `null` no longer reports a
failure; throw instead.
* `TaskRunner.assignmentsOf` is required. A custom runner
stops compiling until it is added. Its parameter is `readonly JobHandle[]`,
an alias of `string`, so nothing about assignability moves. The `@since`
tag is dropped — `TaskRunner` is not re-exported from `src/index.ts`, only
`TaskRunnerProvider` is. See docs/DEPRECATIONS.md, "one permission
decision point".
* code that calls TaskRunner.enqueue, cancel or run
directly must obtain its argument from one of those paths. Implementing
TaskRunner is unaffected: TypeScript compares method parameters
bivariantly, so a runner declaring the wider types still satisfies the
interface.
* `AutoTranslateStrategy` is no longer exported and
`AutoTranslateConfig.strategy` is removed. A host that set `skip_existing` had
automatic runs that left translated fields alone; those runs now re-translate
whole documents, at full provider cost, over reviewed text. The option is refused
rather than ignored. See docs/DEPRECATIONS.md#the-strategy-leaves-the-run.
* `POST /enqueue` refuses a body still carrying `strategy`,
`selection` or `criteria` with a 400 that names what to send instead. See
docs/DEPRECATIONS.md#the-strategy-leaves-the-run.
* the `levels` plugin option is removed, along with
`documentLevel()`, `collectionLevel()`, `fieldLevel()` and the
`TranslationLevel` type. Replace `levels: [documentLevel(), collectionLevel()]`
with `modules: [documentTranslation()]` and
`components: [translateDocumentControl(), bulkTranslationDashboard()]`;
`levels: [fieldLevel()]` becomes `modules: [fieldTranslation()]`. Both lists are
required and either may be empty — an omitted option used to mean two surfaces
silently, and now fails at boot with the replacement in the message.
See docs/DEPRECATIONS.md for the full table.
* **translator:** `translatorPlugin({ experimental: { inlineMarks } })` is
removed, and `experimental` with it. Container-granular rich text is now
selected by a provider declaring `capabilities.inlineMarks` — which the bundled
OpenAI provider does. An install that left the setting off or unset while using
such a provider will translate rich text one container at a time after this
upgrade, which can reorder the pieces of a paragraph. To keep the per-node
behaviour, use a provider that does not declare the capability.
* **translator:** `TranslateCollectionPlugin`, `TranslateCollectionPluginConfig`,
`createTranslatePlugin`, `translateKitField` and `TranslateKitFieldConfig` are
removed. Use `translatorPlugin`, `TranslatorPluginConfig`,
`withFieldTranslation` and `FieldTranslationConfig` instead.

# @focus-reactive/payload-plugin-translator [2.0.0-next.6](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@2.0.0-next.5...@focus-reactive/payload-plugin-translator@2.0.0-next.6) (2026-12-11)


### Bug Fixes

* **translator:** keep path and mark parsing linear on hostile input ([eb0e704](https://github.com/focusreactive/payload-plugins/commit/eb0e704b52bffd2ca62bead03d7c12f4fd0d2647))
* **translator:** refresh the rights when the signed-in user differs ([c015a3c](https://github.com/focusreactive/payload-plugins/commit/c015a3caafa3321a0d6a2a87fcabaca0f648f035))

# @focus-reactive/payload-plugin-translator [2.0.0-next.5](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@2.0.0-next.4...@focus-reactive/payload-plugin-translator@2.0.0-next.5) (2026-12-10)

# @focus-reactive/payload-plugin-translator [2.0.0-next.4](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@2.0.0-next.3...@focus-reactive/payload-plugin-translator@2.0.0-next.4) (2026-12-10)


### Code Refactoring

* **translator:** address a document by its kind, collection or global ([6acfc54](https://github.com/focusreactive/payload-plugins/commit/6acfc54fbe4e7baafb610553ff31985feb0977bb))


### Features

* **translator:** auto-translate a global when it is saved ([0be0679](https://github.com/focusreactive/payload-plugins/commit/0be0679a0a1c4b8f3c9e736a12fb4792a9515f9a))
* **translator:** translate a global from a panel in its edit view ([a06cf18](https://github.com/focusreactive/payload-plugins/commit/a06cf18bffa0676131751924387c473d0f1220b0)), closes [docs/DEPRECATIONS.md#reserved-first-segment-global](https://github.com/docs/DEPRECATIONS.md/issues/reserved-first-segment-global)
* **translator:** translate one field of a global from its control ([49f02d4](https://github.com/focusreactive/payload-plugins/commit/49f02d4192933ade5247946476b8f82f6b1f6b5d))


### BREAKING CHANGES

* **translator:** `global` is reserved as the first path segment of a
route. A host-written module named `global` makes the plugin stop at
start-up and name the module; rename it. `/run` on a document the caller
cannot read now answers 404 instead of 403. See
* **translator:** TranslationTask, AuthorisedWork, RunAssignment,
EnqueueAssignment.work, SystemPromptContext.document and
TranslationRequest.document carry a DocumentAddress instead of
collection and id (collectionSlug and collectionId on the work). A host
that reads these fields stops compiling until it narrows on `kind`, for
example `if (task.kind === "collection") task.collection`. A custom
runner reads `work.document`. Migration for each type is in
packages/payload-plugin-translator/docs/DEPRECATIONS.md.

# @focus-reactive/payload-plugin-translator [2.0.0-next.3](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@2.0.0-next.2...@focus-reactive/payload-plugin-translator@2.0.0-next.3) (2026-12-10)


### Bug Fixes

* **translator:** draw only the admin controls the user may use ([d607cc0](https://github.com/focusreactive/payload-plugins/commit/d607cc03de6294960c05085f8d8f5baaa38a68cd))
* **translator:** the run's Cancel follows the cancel route's rule ([7ada736](https://github.com/focusreactive/payload-plugins/commit/7ada736aeb40221816b53b3319cee7259bcd3e1c))

# @focus-reactive/payload-plugin-translator [2.0.0-next.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@2.0.0-next.1...@focus-reactive/payload-plugin-translator@2.0.0-next.2) (2026-12-10)


### Code Refactoring

* **translator:** lay out the public surface in three entry points ([33c47df](https://github.com/focusreactive/payload-plugins/commit/33c47df88eb31070d5f113561c999fdb1d30ea65))
* **translator:** move three rights to documentTranslation({ access }) ([009502b](https://github.com/focusreactive/payload-plugins/commit/009502b73103b25c0e51a4617e1364da3cf04b6b))


### BREAKING CHANGES

* **translator:** published names moved or were removed. To migrate:
- Import canEncodeSegments, decodeSegments, encodeSegments and the
  provider types from `@focus-reactive/payload-plugin-translator/provider`,
  and the runner types from
  `@focus-reactive/payload-plugin-translator/runner`.
- Stop importing the eleven removed names listed above; tell provider
  failures apart by their `code`, not by class.
- Remove `jobsCollection` from createPayloadJobsRunner options; the
  runner always uses `payload-jobs`.
- Rename `sourceLang` and `targetLang` to `sourceLng` and `targetLng`
  in SystemPromptContext.
- A TranslationTask must now set `handle`.
- A runner reads only the four fields of AuthorisedWork and forwards
  the work it was given; it no longer sees lists, filters or the
  requester. RunnerCapabilities fields may be left out, and a missing
  field means no.
- assertTaskRunnerContract takes the provider in place of the
  `capabilities` argument and reads provider.capabilities.
* **translator:** `translatorPlugin({ access })` takes only
`{ translate }`, and `documentTranslation()` requires
`{ access: { translateInBulk, publish, manageJobs } }`, each a
TranslatorGate with no default. A host that calls
`documentTranslation()` without it fails to compile, or, in plain
JavaScript, stops at startup with a message naming
`documentTranslation({ access })`. To migrate, keep `translate` where
it is and move the other three to the factory. Passing one four-key
object to both places also works.

# @focus-reactive/payload-plugin-translator [2.0.0-next.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@1.0.0...@focus-reactive/payload-plugin-translator@2.0.0-next.1) (2026-12-09)


* feat!: a locale a run never attempted is not reported as failed ([53cf160](https://github.com/focusreactive/payload-plugins/commit/53cf1607e7e7192cb665e0b081ad7b5ae3abb4f7))
* feat!: a provider's failure reaches a person as a reason, not one generic sentence ([5ce4d40](https://github.com/focusreactive/payload-plugins/commit/5ce4d40227c391cdd82efbac6eeef17b8e67d5cf))
* feat!: a request names the fields to translate, not a strategy ([a13052d](https://github.com/focusreactive/payload-plugins/commit/a13052d8a5a5cbc91baaed1458b891ac7678b360))
* feat!: a runner must be able to place its own handles ([93dfeb8](https://github.com/focusreactive/payload-plugins/commit/93dfeb882e51f32a8f375827d0b505c7384f130b))
* feat!: auto-translate loses the strategy option ([1fa6e5d](https://github.com/focusreactive/payload-plugins/commit/1fa6e5d2d61a992101b10010c747588db6f1b2fa))
* feat!: every provider receives rich text by container ([082d177](https://github.com/focusreactive/payload-plugins/commit/082d17703a10108a812f74c26117937309f49895))
* feat!: provenance becomes an ordinary module on a run seam ([17f9c16](https://github.com/focusreactive/payload-plugins/commit/17f9c1623953abbe05d0a9acdb0c224c6dc1d30e)), closes [#198](https://github.com/focusreactive/payload-plugins/issues/198)
* feat!: the deprecated provider surface leaves with the major ([6179d08](https://github.com/focusreactive/payload-plugins/commit/6179d0867b55ff8e00f079bb7524fee70cf7ae3f))
* feat!: the document's translations open in a side panel driven by its state ([5452bdf](https://github.com/focusreactive/payload-plugins/commit/5452bdf727d3e923bef269bca144c51235f079ab))
* feat!: the old admin is swept away, and targetSelection with it ([a936864](https://github.com/focusreactive/payload-plugins/commit/a9368640991b8f3fad9401ea9824574b87dd848c))
* feat!: the OpenAI adapter asks a model, and takes the request body whole ([c21256d](https://github.com/focusreactive/payload-plugins/commit/c21256d75bd9d90e8c7fedd7cd2fc45010bf8208))
* feat!: the port carries segments, and a value may fail on its own ([9e741ac](https://github.com/focusreactive/payload-plugins/commit/9e741ac8fcf1751fb8fcb0709eb65c6ef16ceda4))
* feat!: the provider port takes one request, and failure is thrown ([fd2724a](https://github.com/focusreactive/payload-plugins/commit/fd2724af9729b67a788c4aa2066a46c284055c86))
* feat!: the queue takes only work the rules were asked about ([8d6b18b](https://github.com/focusreactive/payload-plugins/commit/8d6b18bdc50b2973e247240d3a14509ec74ecc82))
* feat(translator)!: a host grants four named capabilities, not one guard ([56f4ed4](https://github.com/focusreactive/payload-plugins/commit/56f4ed41f8d3a4bdde3a500910d590c95776ab33))
* feat(translator)!: bound what a request may ask, and move the prefix ([128f6ae](https://github.com/focusreactive/payload-plugins/commit/128f6ae03dbbfabace590464e7472da7694dc913))
* feat(translator)!: two rights the host wrote and nothing read ([db232ca](https://github.com/focusreactive/payload-plugins/commit/db232ca207810f1abe701273b4e4f14be1bbf4fd))


### Bug Fixes

* a read that names no reader no longer compiles, and the error wrapper drops its cast ([2baa4e4](https://github.com/focusreactive/payload-plugins/commit/2baa4e4c8bfc16ecf6e4242319f21a2c3c6a7d5f))
* an actor the project cannot name is refused before anything is asked ([40bd9ce](https://github.com/focusreactive/payload-plugins/commit/40bd9ce589a4ca117a9c80e46b5f696e4014f77b))
* configuring a field twice no longer undoes the first call ([a6f8163](https://github.com/focusreactive/payload-plugins/commit/a6f816357e301e61cb2e726af84520644cab3bcf))
* the change gate and the stored hash measure the same content ([5fff038](https://github.com/focusreactive/payload-plugins/commit/5fff0383c40aa60a3fc623bb614de4c24bbda0ba))
* the rules are asked about a document, not about one of its languages ([4b00f6e](https://github.com/focusreactive/payload-plugins/commit/4b00f6e7f76384c4838917b1709ca47075c9fca7))
* **translator:** a field not marked localized is left alone everywhere ([425276d](https://github.com/focusreactive/payload-plugins/commit/425276ddb397eeba76731dad028362b835949b45))
* **translator:** a locale shows the same run in the panel and the list ([d14ac8b](https://github.com/focusreactive/payload-plugins/commit/d14ac8bf2359de27755420d5099dc318e26fa8ca))
* **translator:** a locale stands against the source it was translated from ([473edd0](https://github.com/focusreactive/payload-plugins/commit/473edd0e17c5677ad095cc17ade28d105d1f936e))
* **translator:** a right is answered for a panel session, and a sweep is counted ([55a1e4a](https://github.com/focusreactive/payload-plugins/commit/55a1e4a39ed1790e51a2984d7df37443f6878a3b))
* **translator:** a row with no news says so ([84e0ee9](https://github.com/focusreactive/payload-plugins/commit/84e0ee9804887cea1de28990a3475c1b4bdc0223))
* **translator:** a run always ends, and its ending names what happened ([b2b161f](https://github.com/focusreactive/payload-plugins/commit/b2b161f24f599441ac9dcb8a8b479daa352ff1c4))
* **translator:** a run that never started says so too ([692cac6](https://github.com/focusreactive/payload-plugins/commit/692cac6ef98ec33eddf5c9189dc30e28900776a2))
* **translator:** a translation that landed is not bought again ([d43c69a](https://github.com/focusreactive/payload-plugins/commit/d43c69aff32c809ed38eac51a470bd62541396ea))
* **translator:** a value Payload stores once for every locale is not translated ([daa0464](https://github.com/focusreactive/payload-plugins/commit/daa0464705ba384e9c1fe40623d90bbbf1433478))
* **translator:** auto-translate compares against the last publish ([c47c6a5](https://github.com/focusreactive/payload-plugins/commit/c47c6a5e2d4484fbff76f72665bf1b378d334abf))
* **translator:** cancelling a whole collection asks for the bulk right ([7887b3b](https://github.com/focusreactive/payload-plugins/commit/7887b3baf16ebf58e702561d0be4bd76d3084dc0))
* **translator:** cancelling closes the run record, not just the queue ([9faa11b](https://github.com/focusreactive/payload-plugins/commit/9faa11b725eb5dfc7bb6f395d166afe619291e18))
* **translator:** depend on zod 4 to leave the memory-exhaustion advisory behind ([0230d7f](https://github.com/focusreactive/payload-plugins/commit/0230d7f5bea06fab030073969c153fa8d012b337))
* **translator:** emptiness is decided from the values, not from a query ([b3c6ec6](https://github.com/focusreactive/payload-plugins/commit/b3c6ec6411e9810a6fe3914908991716c46c927e))
* **translator:** judge every translation against the current original ([8eb7b15](https://github.com/focusreactive/payload-plugins/commit/8eb7b155a118f666ddd185489068dfc60d887ccd))
* **translator:** one question decides what the queue adapter registered ([cc1fcfd](https://github.com/focusreactive/payload-plugins/commit/cc1fcfdf09e5d8f400193b0e034ef9fd95e42959))
* **translator:** record the leaf a run sent and never got back ([69f1bda](https://github.com/focusreactive/payload-plugins/commit/69f1bda205165fa75552e0b8db3306d7c2f96739)), closes [#197](https://github.com/focusreactive/payload-plugins/issues/197)
* **translator:** the answers for blocks that don't match fit one line ([b7e72fe](https://github.com/focusreactive/payload-plugins/commit/b7e72fe2c598239a2a297815e60e26e56ad030fc))
* **translator:** the merged field-route tests name the text limit ([eb2f6aa](https://github.com/focusreactive/payload-plugins/commit/eb2f6aa112dca2610776803d92006faff54e0c08))
* **translator:** the panel translates from the project default, auto-translate from its own source ([1abacaa](https://github.com/focusreactive/payload-plugins/commit/1abacaa4197103decfcac789006655161ea97f9f))
* **translator:** the receipt stops guessing who wrote the target text ([d0bc719](https://github.com/focusreactive/payload-plugins/commit/d0bc719b6c6f36d412b88727a0b84e2d585b3ba0)), closes [#198](https://github.com/focusreactive/payload-plugins/issues/198)
* **translator:** the shared barrel stops naming what is not exported ([918eece](https://github.com/focusreactive/payload-plugins/commit/918eece263678dbd7bc60912db3471c367a666a7))
* **translator:** warn once about a block in rich text the plugin was not given ([581d9b1](https://github.com/focusreactive/payload-plugins/commit/581d9b1d52cc7defdb1d0a0b3d1cad8f9f30a3eb))
* what the branch review found across the admin steps ([034426b](https://github.com/focusreactive/payload-plugins/commit/034426b085074d3fd2ac27f56994201f1b7e7465))


### Code Refactoring

* a language describes a position, the plugin writes the address ([75c860d](https://github.com/focusreactive/payload-plugins/commit/75c860d71ba93b445618405d5df6ec0a6d3388c3))


### Features

* a chain module can no longer write the document being translated ([ab0cf12](https://github.com/focusreactive/payload-plugins/commit/ab0cf1256618b7351c7de6dab52314543adca6e0))
* a job is resolved to its document before anyone may touch it ([d15b0d5](https://github.com/focusreactive/payload-plugins/commit/d15b0d5ea47b187c330e52bdb7142a06a2fb7ad5))
* a stub module serves the 1.0 admin from memory ([193f857](https://github.com/focusreactive/payload-plugins/commit/193f85732290e9200f5360a174ac9947ed3e95e9))
* a Translations column in the collection list, and a bulk panel on its selection ([75ae1a2](https://github.com/focusreactive/payload-plugins/commit/75ae1a2e66c3238c39c474f682e10939778f20a2))
* an actor we cannot name stops being read as no actor ([53d3d08](https://github.com/focusreactive/payload-plugins/commit/53d3d08148da04e819131f98c880d091dea31114))
* block definitions can be handed to the plugin for rich-text embeds ([9599484](https://github.com/focusreactive/payload-plugins/commit/9599484ece69c0d5c572ac374418b33c28304160))
* enqueue asks whether the caller may change each document ([442d480](https://github.com/focusreactive/payload-plugins/commit/442d4802bd86cf129e2cb1fac7254f239568347a))
* hooks read a document's and a page's translation state ([d0a06ac](https://github.com/focusreactive/payload-plugins/commit/d0a06ac7de4be1648a2632d0f7f476219718b4a8))
* provenance answers the drift rule and keeps unsent claims ([7195218](https://github.com/focusreactive/payload-plugins/commit/7195218ac60b8e4b273e86ed1c398330453529ed))
* text inside a block embedded in a rich text is translated ([5978a22](https://github.com/focusreactive/payload-plugins/commit/5978a2256d5f5a6b457e613e4bdee230a1979a89))
* the admin and the server share one description of what crosses between them ([bcd90d1](https://github.com/focusreactive/payload-plugins/commit/bcd90d1d81f5c6d921ab9436faf02b8d81d1b757))
* the admin client's layers are enforced, not just named ([f812594](https://github.com/focusreactive/payload-plugins/commit/f812594fe5a88f4df89fdd205630ca36103fe1cc))
* the admin forms stop asking for a strategy ([1fc96d4](https://github.com/focusreactive/payload-plugins/commit/1fc96d42eed57cc3eddc9afb6713cd5fcc1054cf))
* the admin is told which actions this installation can serve ([b673515](https://github.com/focusreactive/payload-plugins/commit/b6735155e8a453d1e3de1b3b4b18c34854a55d6e))
* the admin provider builds the repository, and actions refresh on settle ([ef039f1](https://github.com/focusreactive/payload-plugins/commit/ef039f15c85ce074084c40f0eb0fc6a47f1ed2f4))
* the admin reads and acts through one repository contract, proven red first ([823b0a9](https://github.com/focusreactive/payload-plugins/commit/823b0a9cb6bf6140a336b28c1039225001861c5b))
* the admin talks to the plugin's endpoints through an HTTP repository ([fdfa887](https://github.com/focusreactive/payload-plugins/commit/fdfa8876dc0b6176a51518c43ec14420e6e3bcca))
* the conformance suite ships, so a runner author can run it ([7904a46](https://github.com/focusreactive/payload-plugins/commit/7904a46d0105d81ccdbac6b570ed7a917b3fd6f3))
* the field control translates in place, with its states inline ([6294a8c](https://github.com/focusreactive/payload-plugins/commit/6294a8cb48b11fdd17271c9f40a48ba68542b080))
* the guard is asked what the caller wants to do ([1d9fd55](https://github.com/focusreactive/payload-plugins/commit/1d9fd556e76d4e7bf6e445fb9cd38d18ee189089))
* the pipeline is handed the leaves to translate ([1a143e7](https://github.com/focusreactive/payload-plugins/commit/1a143e71cc6327459d005156bef91feaf2f28aa2))
* the rich-text language cuts a container, not a text node ([7ec05b6](https://github.com/focusreactive/payload-plugins/commit/7ec05b6fbaa96d29b641eb254f3e31126e208b33))
* the run carries one list of filters and one context ([a8cbfdf](https://github.com/focusreactive/payload-plugins/commit/a8cbfdfa43579658919c418239596b379b45dea5))
* **translator:** a document larger than one call is translated in several ([ab49f06](https://github.com/focusreactive/payload-plugins/commit/ab49f0637b3ec2a5fa7d7202e87dc2faf7d60ce5))
* **translator:** a field inside a locale's own rows is translated from its paired row ([e6d89cb](https://github.com/focusreactive/payload-plugins/commit/e6d89cb95b86e5ea72a13ac6bf0a1a6acb41ff4e))
* **translator:** a field too long says so instead of failing ([ec59620](https://github.com/focusreactive/payload-plugins/commit/ec59620686f4536938f1a6cf221d216138e4359a))
* **translator:** a host can prove its declared call budget is not a lie ([3e6a036](https://github.com/focusreactive/payload-plugins/commit/3e6a036acef352d7a3582efeb08057b0a74b52af))
* **translator:** a list whose blocks are not linked to the source gets its own tag ([ed8c1a0](https://github.com/focusreactive/payload-plugins/commit/ed8c1a02364690f9b5173572c0d8cb8ef955bc04))
* **translator:** a locale's checkbox is the parent of its fields ([44813d9](https://github.com/focusreactive/payload-plugins/commit/44813d90c88fdeda91390c3ffd69a1e574316181))
* **translator:** a locale's translate actions share one split button, and the panel explains what waits ([68bd6cd](https://github.com/focusreactive/payload-plugins/commit/68bd6cd4954888b0816ba81be4961e083638026d))
* **translator:** a per-locale row carries a hidden link to its source row ([2caf678](https://github.com/focusreactive/payload-plugins/commit/2caf67807454855420f2bd19902a3977c992faa7))
* **translator:** a provider can declare what one call will carry ([57245bd](https://github.com/focusreactive/payload-plugins/commit/57245bdba168c576898bc5ca8655906f81f05c05))
* **translator:** a run remembers how to treat per-locale lists ([ff9ee06](https://github.com/focusreactive/payload-plugins/commit/ff9ee06964c02522dfa243495abec577b42b57e9))
* **translator:** a translation finds its row by link, not by position ([7b24113](https://github.com/focusreactive/payload-plugins/commit/7b24113e770d41e2f76b747f1c61d782ee3fab50))
* **translator:** a value no call can carry says so, and the rest is written ([dea89c4](https://github.com/focusreactive/payload-plugins/commit/dea89c42b312981abd19757714e552f66f4ab2f4))
* **translator:** every caller states whether its work may be divided ([ecf2547](https://github.com/focusreactive/payload-plugins/commit/ecf2547aa77c2de27bf2e78f457c0fd4856366fc))
* **translator:** every translation is made from the default locale ([9096329](https://github.com/focusreactive/payload-plugins/commit/90963296ca80996387a81ad0620072801fc54022))
* **translator:** fields name why they are behind ([f2d0c1f](https://github.com/focusreactive/payload-plugins/commit/f2d0c1f967e19a807cea82d5c0f6913bfc7c7842))
* **translator:** keeping the current translation accepts only the fields whose source changed ([4043835](https://github.com/focusreactive/payload-plugins/commit/4043835110e4efa4cdab64394ee767eb8ff889ad))
* **translator:** let the provider decide how rich text is translated ([4733046](https://github.com/focusreactive/payload-plugins/commit/47330467ecf0601a1c8666880f87ac820688d99d))
* **translator:** one bar under the panel's header starts and steers the document's run ([790e09c](https://github.com/focusreactive/payload-plugins/commit/790e09cb70c312240b0914e7219035d3baf19a0f))
* **translator:** one document, or a list, but never both ([790e45a](https://github.com/focusreactive/payload-plugins/commit/790e45a44a4ec22115fb60f627c5a3cdd2f6772b)), closes [docs/DEPRECATIONS.md#enqueue-splits-into-two-routes](https://github.com/docs/DEPRECATIONS.md/issues/enqueue-splits-into-two-routes)
* **translator:** remove the names nothing calls ([6db3ca6](https://github.com/focusreactive/payload-plugins/commit/6db3ca6e771b7269f62da07c66de9ae5141a8f46))
* **translator:** the access guard drops an action no route asks ([8e2eebd](https://github.com/focusreactive/payload-plugins/commit/8e2eebd251ecb8f8340a4877e847bb4d9974d147))
* **translator:** the admin shows each locale's own rows and asks about unlinked lists ([6351bda](https://github.com/focusreactive/payload-plugins/commit/6351bdab928f2490a4f2957312025a754f070163))
* **translator:** the admin stops naming the run ([0ebed65](https://github.com/focusreactive/payload-plugins/commit/0ebed6594d609418f692db39ce1172bc199466bd))
* **translator:** the admin stub stops being a published surface ([d09073a](https://github.com/focusreactive/payload-plugins/commit/d09073ac3561aad7cee24dfda593a4438907d4dc))
* **translator:** the bulk panel works on the list's own selection ([3eb157d](https://github.com/focusreactive/payload-plugins/commit/3eb157dfab9638a5cc215992e6aaa6df94a4280e))
* **translator:** the client surface stops being a wildcard ([b95ff6c](https://github.com/focusreactive/payload-plugins/commit/b95ff6cd38eda5b5ad2ce46f91f45e5ddb55cadd))
* **translator:** the config refuses what the plugin cannot serve ([25c6aa6](https://github.com/focusreactive/payload-plugins/commit/25c6aa6da3b66627bb6da760e37f919a0fc5048b))
* **translator:** the document panel holds at a narrow width and its small controls can be hit ([7e58e56](https://github.com/focusreactive/payload-plugins/commit/7e58e56c1163fe26c29a5f25e414b9877342c1cb))
* **translator:** the document state says what a run would ask of each locale ([e2e4d30](https://github.com/focusreactive/payload-plugins/commit/e2e4d30b432f1e31b1b4386225e63bb10e25b0f3))
* **translator:** the host's config becomes the plugin's own rules ([0f64c92](https://github.com/focusreactive/payload-plugins/commit/0f64c9258d3211e8bef702c0de3999fa2555aacf))
* **translator:** the job row carries only a pointer ([a8c66cd](https://github.com/focusreactive/payload-plugins/commit/a8c66cd5f22c74f9c89ad21d3bdb57056e362f45))
* **translator:** the list's Cancel stops what is ticked, or the view after it names the count ([dc06de5](https://github.com/focusreactive/payload-plugins/commit/dc06de5ce32a5f9738dfcaca90e09c4ba6957558))
* **translator:** the OpenAI adapter ships a call budget, and stale prose stops saying a request is indivisible ([0e028f4](https://github.com/focusreactive/payload-plugins/commit/0e028f45c6f304a47198980d4bd0b2fa3c77d6fc))
* **translator:** the panel and field control share one set of parts ([231270a](https://github.com/focusreactive/payload-plugins/commit/231270acb3dfbbc60e0f60c78b79ec61ec5e293e))
* **translator:** the state reads answer from the host's own data ([921ebe5](https://github.com/focusreactive/payload-plugins/commit/921ebe58ebedeb4a14b9448c00effd1610bff10a))
* two routes ask before they read or spend ([7773aa3](https://github.com/focusreactive/payload-plugins/commit/7773aa3806a2590263ef90618e1745407eea636f))


### BREAKING CHANGES

* the routes answer under `/api/translator/...` instead
of `/api/translate/...`, so a host that proxies or allow-lists these
paths, or that set no `basePath`, must follow. A request naming more
than 500 documents is refused; a host that queued more in one call must
raise `maxDocumentsPerRequest`.
* `access` must now be reachable by three more units, which
the plugin wires itself. A host that builds the route factories directly
passes the same record it already passes.

KNOWN LIMIT: `publish` is asked when work is queued and not re-asked when
it runs, so a right revoked while work waits in the queue does not stop
it. What still holds is that the recorded requester must be able to write
that locale, or nothing is written. Auto-translate decides publication on
its own and asks nothing: the editor's save is what authorises that work.
* `AccessGuard`, `AccessGuardRequest`, `AnyAccessGuard` and
`TranslatorAction` are no longer exported. `access` takes
`{ translate, translateInBulk, publish, manageJobs }`, each a function of
`{ req, channel }`, in place of `{ check({ req, action }) }`. A project
keeping its plugins' rights in one access policy can pass that plugin's
entry unchanged.
* **translator:** POST {basePath}/field no longer answers 413 for an oversized
field. It answers 200 with status "noop" and reason "too-long".
* **translator:** `cancel-by-collection` is removed from
`TranslatorAction`. An access guard that names it stops compiling;
drop that case. Nothing dispatched it, so no request is answered
differently.
* **translator:** `sourceLocale` is removed from `withAutoTranslate`.
A collection whose `sourceLocale` names another locale than
`localization.defaultLocale` refuses to start; one naming the default
starts with a warning. `source_lng` is removed from
`POST {basePath}/enqueue` and `/enqueue-list`: sent at any value, it
is refused with 400. On `/field`, when sent, it must be the default
locale or the request is refused with 400. The admin no longer offers
a choice of source. To migrate, remove `sourceLocale` and stop sending
`source_lng` to the enqueue routes; a project that translated from
another locale makes that locale its `localization.defaultLocale`.
* **translator:** any deep import under
`@focus-reactive/payload-plugin-translator/client/` other than the four
component paths now fails with `ERR_PACKAGE_PATH_NOT_EXPORTED`. Nothing
under there was documented; it was reachable only because the pattern
reached everything. The four that remain are
`client/app/cache/CacheProvider`,
`client/widgets/translate-document/ui/TranslateDocument.server`,
`client/widgets/bulk-translation-dashboard/ui/BulkTranslationDashboard.server`
and `client/widgets/translate-field-control/ui/TranslateFieldControl`.
* **translator:** `POST {basePath}/enqueue` now accepts exactly one
document, and the two sizes of request are two routes.
1. A caller naming several documents there is refused with 400. Send
   them to `POST {basePath}/enqueue-list`.
2. `select_all` is refused by `/enqueue` at any value, `false` included,
   which the old route accepted. A request for a whole collection goes
   to the list route. Dropping the key instead would have answered
   success for a run over the one document `collection_id` carried.
3. An access guard that answers by an explicit list of action names
   refuses `/enqueue-list` until it adds `enqueue-list` to that list.
   The refusal is a 403, which in the admin looks like bulk translation
   quietly doing nothing. Guards answering a predicate are unaffected.
The list route takes rule filters only: `{ kind: "rule", name }` is a
question the server answers per document, while
`{ kind: "leaves", addresses }` names the one document it was read from.
Clients of the package: `EnqueueRequest` is replaced by
`EnqueueDocumentRequest` and `EnqueueListRequest`, and the admin
repository's `enqueue` by `enqueueDocument` and `enqueueList`.

Refs: docs/plans/2026-11-25-one-document-or-a-list.task.md,
* **translator:** the `@focus-reactive/payload-plugin-translator/stub` entry point
is removed. It served an in-memory fake for developing against the plugin's
admin and was never documented. Nothing replaces it.
* **translator:** a project that sets `versions.drafts.localizeStatus` on a
collection passed to the translator, together with `experimental.localizeStatus`
at the root, no longer starts. Turn the setting off for that collection, or stop
passing the collection to the translator. A collection whose auto-translate
targets are all unknown to the project no longer starts either; give it a target
the project declares, or drop `withAutoTranslate` from it.
* **translator:** `DELETE {basePath}/cancel` no longer accepts `{ ids }`;
it takes `{ collection_slug, collection_id, select_all? }`.
`DELETE {basePath}/cancel-by-collection/:collection_slug` is removed --
send `select_all: true` to `/cancel` instead. `POST {basePath}/run/:id`
is now `POST {basePath}/run/:collection_slug/:collection_id`. The status
payloads no longer carry the run's `id`. The `cancel-by-collection`
action stays in `TranslatorAction` so existing guards keep working.
* **translator:** a translation job queued before 1.0 will not run after
upgrading. Let the queue drain before upgrading to 1.0. Such a job is
logged against its job id and skipped; it is not retried, and nothing is
translated for it.
* the `targetSelection` option and the `TargetSelectionMode`
type are removed — the document panel acts per locale and the collection
panel always offers locales as checkboxes.
* manual translations are always saved as drafts — the
"publish after translation" checkbox is gone from the document panel; the
popover form and its target-selection control are replaced by the panel.
* `PathSegment` is now `unknown` rather than `string | number`. It reaches the
published declarations through `TranslationModule` → `ConfigTimeContext` → `LanguageTable`, so
anyone reading address tokens along that chain must narrow before use.
* a rich text holding an embedded block hashes differently and reads out of
date once, because its embedded text was never translated and the receipt never said so. A
rich text whose only text sits inside such a block gains a fingerprint entry it never had. A
field with nothing embedded in it is unchanged.
* `onFailed` no longer fires for a locale a run never attempted;
`onAbandoned` fires instead. A host counting closed locales through `onFailed`
keeps compiling and will see fewer calls.
* `openAIComplete` is now `askOpenAI`, `CompletionFn` is
`AskModel`, `CompletionRequest` is `ModelRequest`, and `OpenAISamplingParams` is
replaced by `OpenAIParams`, which carries the model alongside the sampling
fields. `openAIComplete({ client, model, sampling })` becomes
`askOpenAI({ client, params })`.
* `createOpenAIProvider`, `OpenAITranslationProvider`,
`OpenAIProviderConfig` and `loadOpenAIClient` are removed. Build a provider with
`createTranslationProvider` over `openAIComplete` and a client you construct
yourself. A positional language argument is no longer accepted. `sourceLng` must
name a language; `''` no longer means auto-detect.
* a provider failure that reaches a host through the pipeline is
now a `TranslationFailed` carrying the same `code`, not the provider's own error
class. `error instanceof TranslationProviderError` no longer matches it; the typed
error travels on `cause`.
* a provider no longer receives and returns plain strings. `TranslatableValue`
arrives as `{ kind: "text" }` or `{ kind: "segments" }` and must be answered in the same kind;
`TranslationInput` is `Readonly` and the stage hands over a copy. `ValueFailureCode` lets one value
fail without failing the call. The `experimental.dryRun` option is removed. A provider that returned
a marked string can keep doing so with the exported `encodeSegments`, `decodeSegments`,
`canEncodeSegments` and `inlineMarksInstruction`.
* `TranslationProvider.capabilities` and `TranslationProviderConfig.capabilities` are
removed. A provider now receives every formatted paragraph as one marked string and must return each
mark exactly once; a reply that does not is left in the source language and logged. Step 4 of the
same release gives a provider without a language model a way to translate the pieces on its own.
* a custom `TranslationProvider` implements `translate(input, request)` and reads
the languages from `request.sourceLng` / `request.targetLng`. Returning `null` no longer reports a
failure; throw instead.
* `TaskRunner.assignmentsOf` is required. A custom runner
stops compiling until it is added. Its parameter is `readonly JobHandle[]`,
an alias of `string`, so nothing about assignability moves. The `@since`
tag is dropped — `TaskRunner` is not re-exported from `src/index.ts`, only
`TaskRunnerProvider` is. See docs/DEPRECATIONS.md, "one permission
decision point".
* code that calls TaskRunner.enqueue, cancel or run
directly must obtain its argument from one of those paths. Implementing
TaskRunner is unaffected: TypeScript compares method parameters
bivariantly, so a runner declaring the wider types still satisfies the
interface.
* `AutoTranslateStrategy` is no longer exported and
`AutoTranslateConfig.strategy` is removed. A host that set `skip_existing` had
automatic runs that left translated fields alone; those runs now re-translate
whole documents, at full provider cost, over reviewed text. The option is refused
rather than ignored. See docs/DEPRECATIONS.md#the-strategy-leaves-the-run.
* `POST /enqueue` refuses a body still carrying `strategy`,
`selection` or `criteria` with a 400 that names what to send instead. See
docs/DEPRECATIONS.md#the-strategy-leaves-the-run.
* the `levels` plugin option is removed, along with
`documentLevel()`, `collectionLevel()`, `fieldLevel()` and the
`TranslationLevel` type. Replace `levels: [documentLevel(), collectionLevel()]`
with `modules: [documentTranslation()]` and
`components: [translateDocumentControl(), bulkTranslationDashboard()]`;
`levels: [fieldLevel()]` becomes `modules: [fieldTranslation()]`. Both lists are
required and either may be empty — an omitted option used to mean two surfaces
silently, and now fails at boot with the replacement in the message.
See docs/DEPRECATIONS.md for the full table.
* **translator:** `translatorPlugin({ experimental: { inlineMarks } })` is
removed, and `experimental` with it. Container-granular rich text is now
selected by a provider declaring `capabilities.inlineMarks` — which the bundled
OpenAI provider does. An install that left the setting off or unset while using
such a provider will translate rich text one container at a time after this
upgrade, which can reorder the pieces of a paragraph. To keep the per-node
behaviour, use a provider that does not declare the capability.
* **translator:** `TranslateCollectionPlugin`, `TranslateCollectionPluginConfig`,
`createTranslatePlugin`, `translateKitField` and `TranslateKitFieldConfig` are
removed. Use `translatorPlugin`, `TranslatorPluginConfig`,
`withFieldTranslation` and `FieldTranslationConfig` instead.

# @focus-reactive/payload-plugin-translator [1.0.0-next.25](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@1.0.0-next.24...@focus-reactive/payload-plugin-translator@1.0.0-next.25) (2026-12-09)


### Bug Fixes

* **translator:** warn once about a block in rich text the plugin was not given ([581d9b1](https://github.com/focusreactive/payload-plugins/commit/581d9b1d52cc7defdb1d0a0b3d1cad8f9f30a3eb))

# @focus-reactive/payload-plugin-translator [1.0.0-next.24](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@1.0.0-next.23...@focus-reactive/payload-plugin-translator@1.0.0-next.24) (2026-12-09)


### Bug Fixes

* **translator:** the answers for blocks that don't match fit one line ([b7e72fe](https://github.com/focusreactive/payload-plugins/commit/b7e72fe2c598239a2a297815e60e26e56ad030fc))


### Features

* **translator:** a list whose blocks are not linked to the source gets its own tag ([ed8c1a0](https://github.com/focusreactive/payload-plugins/commit/ed8c1a02364690f9b5173572c0d8cb8ef955bc04))
* **translator:** a locale's checkbox is the parent of its fields ([44813d9](https://github.com/focusreactive/payload-plugins/commit/44813d90c88fdeda91390c3ffd69a1e574316181))
* **translator:** a locale's translate actions share one split button, and the panel explains what waits ([68bd6cd](https://github.com/focusreactive/payload-plugins/commit/68bd6cd4954888b0816ba81be4961e083638026d))
* **translator:** keeping the current translation accepts only the fields whose source changed ([4043835](https://github.com/focusreactive/payload-plugins/commit/4043835110e4efa4cdab64394ee767eb8ff889ad))
* **translator:** one bar under the panel's header starts and steers the document's run ([790e09c](https://github.com/focusreactive/payload-plugins/commit/790e09cb70c312240b0914e7219035d3baf19a0f))
* **translator:** the bulk panel works on the list's own selection ([3eb157d](https://github.com/focusreactive/payload-plugins/commit/3eb157dfab9638a5cc215992e6aaa6df94a4280e))
* **translator:** the document panel holds at a narrow width and its small controls can be hit ([7e58e56](https://github.com/focusreactive/payload-plugins/commit/7e58e56c1163fe26c29a5f25e414b9877342c1cb))
* **translator:** the list's Cancel stops what is ticked, or the view after it names the count ([dc06de5](https://github.com/focusreactive/payload-plugins/commit/dc06de5ce32a5f9738dfcaca90e09c4ba6957558))
* **translator:** the panel and field control share one set of parts ([231270a](https://github.com/focusreactive/payload-plugins/commit/231270acb3dfbbc60e0f60c78b79ec61ec5e293e))

# @focus-reactive/payload-plugin-translator [1.0.0-next.23](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@1.0.0-next.22...@focus-reactive/payload-plugin-translator@1.0.0-next.23) (2026-12-07)


### Bug Fixes

* **translator:** judge every translation against the current original ([8eb7b15](https://github.com/focusreactive/payload-plugins/commit/8eb7b155a118f666ddd185489068dfc60d887ccd))

# @focus-reactive/payload-plugin-translator [1.0.0-next.22](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@1.0.0-next.21...@focus-reactive/payload-plugin-translator@1.0.0-next.22) (2026-12-07)

# @focus-reactive/payload-plugin-translator [1.0.0-next.21](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@1.0.0-next.20...@focus-reactive/payload-plugin-translator@1.0.0-next.21) (2026-12-07)


### Bug Fixes

* **translator:** a value Payload stores once for every locale is not translated ([daa0464](https://github.com/focusreactive/payload-plugins/commit/daa0464705ba384e9c1fe40623d90bbbf1433478))

# @focus-reactive/payload-plugin-translator [1.0.0-next.20](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@1.0.0-next.19...@focus-reactive/payload-plugin-translator@1.0.0-next.20) (2026-12-06)


### Features

* **translator:** a field inside a locale's own rows is translated from its paired row ([e6d89cb](https://github.com/focusreactive/payload-plugins/commit/e6d89cb95b86e5ea72a13ac6bf0a1a6acb41ff4e))
* **translator:** a per-locale row carries a hidden link to its source row ([2caf678](https://github.com/focusreactive/payload-plugins/commit/2caf67807454855420f2bd19902a3977c992faa7))
* **translator:** a run remembers how to treat per-locale lists ([ff9ee06](https://github.com/focusreactive/payload-plugins/commit/ff9ee06964c02522dfa243495abec577b42b57e9))
* **translator:** a translation finds its row by link, not by position ([7b24113](https://github.com/focusreactive/payload-plugins/commit/7b24113e770d41e2f76b747f1c61d782ee3fab50))
* **translator:** the admin shows each locale's own rows and asks about unlinked lists ([6351bda](https://github.com/focusreactive/payload-plugins/commit/6351bdab928f2490a4f2957312025a754f070163))
* **translator:** the document state says what a run would ask of each locale ([e2e4d30](https://github.com/focusreactive/payload-plugins/commit/e2e4d30b432f1e31b1b4386225e63bb10e25b0f3))

# @focus-reactive/payload-plugin-translator [1.0.0-next.19](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@1.0.0-next.18...@focus-reactive/payload-plugin-translator@1.0.0-next.19) (2026-12-05)


* feat(translator)!: a host grants four named capabilities, not one guard ([56f4ed4](https://github.com/focusreactive/payload-plugins/commit/56f4ed41f8d3a4bdde3a500910d590c95776ab33))
* feat(translator)!: bound what a request may ask, and move the prefix ([128f6ae](https://github.com/focusreactive/payload-plugins/commit/128f6ae03dbbfabace590464e7472da7694dc913))
* feat(translator)!: two rights the host wrote and nothing read ([db232ca](https://github.com/focusreactive/payload-plugins/commit/db232ca207810f1abe701273b4e4f14be1bbf4fd))


### Bug Fixes

* check access in every plugin through one shared guard ([#295](https://github.com/focusreactive/payload-plugins/issues/295)) ([87c1a07](https://github.com/focusreactive/payload-plugins/commit/87c1a076019266027f3ccb1d49bede24a6c7b55d))
* **translator:** a field not marked localized is left alone everywhere ([425276d](https://github.com/focusreactive/payload-plugins/commit/425276ddb397eeba76731dad028362b835949b45))
* **translator:** a right is answered for a panel session, and a sweep is counted ([55a1e4a](https://github.com/focusreactive/payload-plugins/commit/55a1e4a39ed1790e51a2984d7df37443f6878a3b))
* **translator:** cancelling a whole collection asks for the bulk right ([7887b3b](https://github.com/focusreactive/payload-plugins/commit/7887b3baf16ebf58e702561d0be4bd76d3084dc0))
* **translator:** the merged field-route tests name the text limit ([eb2f6aa](https://github.com/focusreactive/payload-plugins/commit/eb2f6aa112dca2610776803d92006faff54e0c08))


### Features

* **translator:** a document larger than one call is translated in several ([ab49f06](https://github.com/focusreactive/payload-plugins/commit/ab49f0637b3ec2a5fa7d7202e87dc2faf7d60ce5))
* **translator:** a field too long says so instead of failing ([ec59620](https://github.com/focusreactive/payload-plugins/commit/ec59620686f4536938f1a6cf221d216138e4359a))
* **translator:** a host can prove its declared call budget is not a lie ([3e6a036](https://github.com/focusreactive/payload-plugins/commit/3e6a036acef352d7a3582efeb08057b0a74b52af))
* **translator:** a provider can declare what one call will carry ([57245bd](https://github.com/focusreactive/payload-plugins/commit/57245bdba168c576898bc5ca8655906f81f05c05))
* **translator:** a value no call can carry says so, and the rest is written ([dea89c4](https://github.com/focusreactive/payload-plugins/commit/dea89c42b312981abd19757714e552f66f4ab2f4))
* **translator:** every caller states whether its work may be divided ([ecf2547](https://github.com/focusreactive/payload-plugins/commit/ecf2547aa77c2de27bf2e78f457c0fd4856366fc))
* **translator:** the OpenAI adapter ships a call budget, and stale prose stops saying a request is indivisible ([0e028f4](https://github.com/focusreactive/payload-plugins/commit/0e028f45c6f304a47198980d4bd0b2fa3c77d6fc))


### BREAKING CHANGES

* the routes answer under `/api/translator/...` instead
of `/api/translate/...`, so a host that proxies or allow-lists these
paths, or that set no `basePath`, must follow. A request naming more
than 500 documents is refused; a host that queued more in one call must
raise `maxDocumentsPerRequest`.
* `access` must now be reachable by three more units, which
the plugin wires itself. A host that builds the route factories directly
passes the same record it already passes.

KNOWN LIMIT: `publish` is asked when work is queued and not re-asked when
it runs, so a right revoked while work waits in the queue does not stop
it. What still holds is that the recorded requester must be able to write
that locale, or nothing is written. Auto-translate decides publication on
its own and asks nothing: the editor's save is what authorises that work.
* `AccessGuard`, `AccessGuardRequest`, `AnyAccessGuard` and
`TranslatorAction` are no longer exported. `access` takes
`{ translate, translateInBulk, publish, manageJobs }`, each a function of
`{ req, channel }`, in place of `{ check({ req, action }) }`. A project
keeping its plugins' rights in one access policy can pass that plugin's
entry unchanged.
* every plugin requires an access policy built with @focus-reactive/payload-plugin-guard and Payload 3.90 or newer. The upgrade guide in each package README lists the changes.
* **translator:** POST {basePath}/field no longer answers 413 for an oversized
field. It answers 200 with status "noop" and reason "too-long".

# @focus-reactive/payload-plugin-translator [1.0.0-next.18](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@1.0.0-next.17...@focus-reactive/payload-plugin-translator@1.0.0-next.18) (2026-12-03)


### Bug Fixes

* **translator:** require a signed-in caller and document access ([2947023](https://github.com/focusreactive/payload-plugins/commit/29470231b7db8aaccd5640a5aca0a8aa4661a7c1))

# @focus-reactive/payload-plugin-translator [1.0.0-next.17](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@1.0.0-next.16...@focus-reactive/payload-plugin-translator@1.0.0-next.17) (2026-12-01)

# @focus-reactive/payload-plugin-translator [1.0.0-next.16](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@1.0.0-next.15...@focus-reactive/payload-plugin-translator@1.0.0-next.16) (2026-12-01)


### Features

* **translator:** the access guard drops an action no route asks ([8e2eebd](https://github.com/focusreactive/payload-plugins/commit/8e2eebd251ecb8f8340a4877e847bb4d9974d147))


### BREAKING CHANGES

* **translator:** `cancel-by-collection` is removed from
`TranslatorAction`. An access guard that names it stops compiling;
drop that case. Nothing dispatched it, so no request is answered
differently.

# @focus-reactive/payload-plugin-translator [1.0.0-next.15](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@1.0.0-next.14...@focus-reactive/payload-plugin-translator@1.0.0-next.15) (2026-11-29)


### Bug Fixes

* **translator:** the shared barrel stops naming what is not exported ([918eece](https://github.com/focusreactive/payload-plugins/commit/918eece263678dbd7bc60912db3471c367a666a7))


### Features

* **translator:** the client surface stops being a wildcard ([b95ff6c](https://github.com/focusreactive/payload-plugins/commit/b95ff6cd38eda5b5ad2ce46f91f45e5ddb55cadd))


### BREAKING CHANGES

* **translator:** any deep import under
`@focus-reactive/payload-plugin-translator/client/` other than the four
component paths now fails with `ERR_PACKAGE_PATH_NOT_EXPORTED`. Nothing
under there was documented; it was reachable only because the pattern
reached everything. The four that remain are
`client/app/cache/CacheProvider`,
`client/widgets/translate-document/ui/TranslateDocument.server`,
`client/widgets/bulk-translation-dashboard/ui/BulkTranslationDashboard.server`
and `client/widgets/translate-field-control/ui/TranslateFieldControl`.

# @focus-reactive/payload-plugin-translator [1.0.0-next.14](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@1.0.0-next.13...@focus-reactive/payload-plugin-translator@1.0.0-next.14) (2026-11-29)


### Bug Fixes

* **translator:** the panel translates from the project default, auto-translate from its own source ([1abacaa](https://github.com/focusreactive/payload-plugins/commit/1abacaa4197103decfcac789006655161ea97f9f))


### Features

* **translator:** every translation is made from the default locale ([9096329](https://github.com/focusreactive/payload-plugins/commit/90963296ca80996387a81ad0620072801fc54022))
* **translator:** fields name why they are behind ([f2d0c1f](https://github.com/focusreactive/payload-plugins/commit/f2d0c1f967e19a807cea82d5c0f6913bfc7c7842))


### BREAKING CHANGES

* **translator:** `sourceLocale` is removed from `withAutoTranslate`.
A collection whose `sourceLocale` names another locale than
`localization.defaultLocale` refuses to start; one naming the default
starts with a warning. `source_lng` is removed from
`POST {basePath}/enqueue` and `/enqueue-list`: sent at any value, it
is refused with 400. On `/field`, when sent, it must be the default
locale or the request is refused with 400. The admin no longer offers
a choice of source. To migrate, remove `sourceLocale` and stop sending
`source_lng` to the enqueue routes; a project that translated from
another locale makes that locale its `localization.defaultLocale`.

# @focus-reactive/payload-plugin-translator [1.0.0-next.13](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@1.0.0-next.12...@focus-reactive/payload-plugin-translator@1.0.0-next.13) (2026-11-29)


### Bug Fixes

* **translator:** a locale shows the same run in the panel and the list ([d14ac8b](https://github.com/focusreactive/payload-plugins/commit/d14ac8bf2359de27755420d5099dc318e26fa8ca))
* **translator:** a locale stands against the source it was translated from ([473edd0](https://github.com/focusreactive/payload-plugins/commit/473edd0e17c5677ad095cc17ade28d105d1f936e))

# @focus-reactive/payload-plugin-translator [1.0.0-next.12](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@1.0.0-next.11...@focus-reactive/payload-plugin-translator@1.0.0-next.12) (2026-11-25)


* feat!: the document's translations open in a side panel driven by its state ([5452bdf](https://github.com/focusreactive/payload-plugins/commit/5452bdf727d3e923bef269bca144c51235f079ab))
* feat!: the old admin is swept away, and targetSelection with it ([a936864](https://github.com/focusreactive/payload-plugins/commit/a9368640991b8f3fad9401ea9824574b87dd848c))


### Bug Fixes

* **translator:** a row with no news says so ([84e0ee9](https://github.com/focusreactive/payload-plugins/commit/84e0ee9804887cea1de28990a3475c1b4bdc0223))
* **translator:** a run always ends, and its ending names what happened ([b2b161f](https://github.com/focusreactive/payload-plugins/commit/b2b161f24f599441ac9dcb8a8b479daa352ff1c4))
* **translator:** a run that never started says so too ([692cac6](https://github.com/focusreactive/payload-plugins/commit/692cac6ef98ec33eddf5c9189dc30e28900776a2))
* **translator:** a translation that landed is not bought again ([d43c69a](https://github.com/focusreactive/payload-plugins/commit/d43c69aff32c809ed38eac51a470bd62541396ea))
* **translator:** auto-translate compares against the last publish ([c47c6a5](https://github.com/focusreactive/payload-plugins/commit/c47c6a5e2d4484fbff76f72665bf1b378d334abf))
* **translator:** cancelling closes the run record, not just the queue ([9faa11b](https://github.com/focusreactive/payload-plugins/commit/9faa11b725eb5dfc7bb6f395d166afe619291e18))
* **translator:** emptiness is decided from the values, not from a query ([b3c6ec6](https://github.com/focusreactive/payload-plugins/commit/b3c6ec6411e9810a6fe3914908991716c46c927e))
* **translator:** one question decides what the queue adapter registered ([cc1fcfd](https://github.com/focusreactive/payload-plugins/commit/cc1fcfdf09e5d8f400193b0e034ef9fd95e42959))
* what the branch review found across the admin steps ([034426b](https://github.com/focusreactive/payload-plugins/commit/034426b085074d3fd2ac27f56994201f1b7e7465))


### Features

* a stub module serves the 1.0 admin from memory ([193f857](https://github.com/focusreactive/payload-plugins/commit/193f85732290e9200f5360a174ac9947ed3e95e9))
* a Translations column in the collection list, and a bulk panel on its selection ([75ae1a2](https://github.com/focusreactive/payload-plugins/commit/75ae1a2e66c3238c39c474f682e10939778f20a2))
* hooks read a document's and a page's translation state ([d0a06ac](https://github.com/focusreactive/payload-plugins/commit/d0a06ac7de4be1648a2632d0f7f476219718b4a8))
* the admin and the server share one description of what crosses between them ([bcd90d1](https://github.com/focusreactive/payload-plugins/commit/bcd90d1d81f5c6d921ab9436faf02b8d81d1b757))
* the admin client's layers are enforced, not just named ([f812594](https://github.com/focusreactive/payload-plugins/commit/f812594fe5a88f4df89fdd205630ca36103fe1cc))
* the admin is told which actions this installation can serve ([b673515](https://github.com/focusreactive/payload-plugins/commit/b6735155e8a453d1e3de1b3b4b18c34854a55d6e))
* the admin provider builds the repository, and actions refresh on settle ([ef039f1](https://github.com/focusreactive/payload-plugins/commit/ef039f15c85ce074084c40f0eb0fc6a47f1ed2f4))
* the admin reads and acts through one repository contract, proven red first ([823b0a9](https://github.com/focusreactive/payload-plugins/commit/823b0a9cb6bf6140a336b28c1039225001861c5b))
* the admin talks to the plugin's endpoints through an HTTP repository ([fdfa887](https://github.com/focusreactive/payload-plugins/commit/fdfa8876dc0b6176a51518c43ec14420e6e3bcca))
* the field control translates in place, with its states inline ([6294a8c](https://github.com/focusreactive/payload-plugins/commit/6294a8cb48b11fdd17271c9f40a48ba68542b080))
* **translator:** one document, or a list, but never both ([790e45a](https://github.com/focusreactive/payload-plugins/commit/790e45a44a4ec22115fb60f627c5a3cdd2f6772b)), closes [docs/DEPRECATIONS.md#enqueue-splits-into-two-routes](https://github.com/docs/DEPRECATIONS.md/issues/enqueue-splits-into-two-routes)
* **translator:** the admin stub stops being a published surface ([d09073a](https://github.com/focusreactive/payload-plugins/commit/d09073ac3561aad7cee24dfda593a4438907d4dc))
* **translator:** the config refuses what the plugin cannot serve ([25c6aa6](https://github.com/focusreactive/payload-plugins/commit/25c6aa6da3b66627bb6da760e37f919a0fc5048b))
* **translator:** the host's config becomes the plugin's own rules ([0f64c92](https://github.com/focusreactive/payload-plugins/commit/0f64c9258d3211e8bef702c0de3999fa2555aacf))
* **translator:** the state reads answer from the host's own data ([921ebe5](https://github.com/focusreactive/payload-plugins/commit/921ebe58ebedeb4a14b9448c00effd1610bff10a))


### BREAKING CHANGES

* **translator:** `POST {basePath}/enqueue` now accepts exactly one
document, and the two sizes of request are two routes.
1. A caller naming several documents there is refused with 400. Send
   them to `POST {basePath}/enqueue-list`.
2. `select_all` is refused by `/enqueue` at any value, `false` included,
   which the old route accepted. A request for a whole collection goes
   to the list route. Dropping the key instead would have answered
   success for a run over the one document `collection_id` carried.
3. An access guard that answers by an explicit list of action names
   refuses `/enqueue-list` until it adds `enqueue-list` to that list.
   The refusal is a 403, which in the admin looks like bulk translation
   quietly doing nothing. Guards answering a predicate are unaffected.
The list route takes rule filters only: `{ kind: "rule", name }` is a
question the server answers per document, while
`{ kind: "leaves", addresses }` names the one document it was read from.
Clients of the package: `EnqueueRequest` is replaced by
`EnqueueDocumentRequest` and `EnqueueListRequest`, and the admin
repository's `enqueue` by `enqueueDocument` and `enqueueList`.

Refs: docs/plans/2026-11-25-one-document-or-a-list.task.md,
* **translator:** the `@focus-reactive/payload-plugin-translator/stub` entry point
is removed. It served an in-memory fake for developing against the plugin's
admin and was never documented. Nothing replaces it.
* **translator:** a project that sets `versions.drafts.localizeStatus` on a
collection passed to the translator, together with `experimental.localizeStatus`
at the root, no longer starts. Turn the setting off for that collection, or stop
passing the collection to the translator. A collection whose auto-translate
targets are all unknown to the project no longer starts either; give it a target
the project declares, or drop `withAutoTranslate` from it.
* the `targetSelection` option and the `TargetSelectionMode`
type are removed — the document panel acts per locale and the collection
panel always offers locales as checkboxes.
* manual translations are always saved as drafts — the
"publish after translation" checkbox is gone from the document panel; the
popover form and its target-selection control are replaced by the panel.

# @focus-reactive/payload-plugin-translator [1.0.0-next.11](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@1.0.0-next.10...@focus-reactive/payload-plugin-translator@1.0.0-next.11) (2026-11-18)


### Features

* **translator:** the admin stops naming the run ([0ebed65](https://github.com/focusreactive/payload-plugins/commit/0ebed6594d609418f692db39ce1172bc199466bd))
* **translator:** the job row carries only a pointer ([a8c66cd](https://github.com/focusreactive/payload-plugins/commit/a8c66cd5f22c74f9c89ad21d3bdb57056e362f45))


### BREAKING CHANGES

* **translator:** `DELETE {basePath}/cancel` no longer accepts `{ ids }`;
it takes `{ collection_slug, collection_id, select_all? }`.
`DELETE {basePath}/cancel-by-collection/:collection_slug` is removed --
send `select_all: true` to `/cancel` instead. `POST {basePath}/run/:id`
is now `POST {basePath}/run/:collection_slug/:collection_id`. The status
payloads no longer carry the run's `id`. The `cancel-by-collection`
action stays in `TranslatorAction` so existing guards keep working.
* **translator:** a translation job queued before 1.0 will not run after
upgrading. Let the queue drain before upgrading to 1.0. Such a job is
logged against its job id and skipped; it is not retried, and nothing is
translated for it.

# @focus-reactive/payload-plugin-translator [1.0.0-next.10](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@1.0.0-next.9...@focus-reactive/payload-plugin-translator@1.0.0-next.10) (2026-11-18)


### Bug Fixes

* configuring a field twice no longer undoes the first call ([a6f8163](https://github.com/focusreactive/payload-plugins/commit/a6f816357e301e61cb2e726af84520644cab3bcf))
* the change gate and the stored hash measure the same content ([5fff038](https://github.com/focusreactive/payload-plugins/commit/5fff0383c40aa60a3fc623bb614de4c24bbda0ba))


### Code Refactoring

* a language describes a position, the plugin writes the address ([75c860d](https://github.com/focusreactive/payload-plugins/commit/75c860d71ba93b445618405d5df6ec0a6d3388c3))


### Features

* block definitions can be handed to the plugin for rich-text embeds ([9599484](https://github.com/focusreactive/payload-plugins/commit/9599484ece69c0d5c572ac374418b33c28304160))
* text inside a block embedded in a rich text is translated ([5978a22](https://github.com/focusreactive/payload-plugins/commit/5978a2256d5f5a6b457e613e4bdee230a1979a89))
* the rich-text language cuts a container, not a text node ([7ec05b6](https://github.com/focusreactive/payload-plugins/commit/7ec05b6fbaa96d29b641eb254f3e31126e208b33))
* **translator:** bring the translation popups in line with the Payload admin ([23a5109](https://github.com/focusreactive/payload-plugins/commit/23a51093bd9c77f384989f1604d397b286916fe6))


### BREAKING CHANGES

* `PathSegment` is now `unknown` rather than `string | number`. It reaches the
published declarations through `TranslationModule` → `ConfigTimeContext` → `LanguageTable`, so
anyone reading address tokens along that chain must narrow before use.
* a rich text holding an embedded block hashes differently and reads out of
date once, because its embedded text was never translated and the receipt never said so. A
rich text whose only text sits inside such a block gains a fingerprint entry it never had. A
field with nothing embedded in it is unchanged.

## @focus-reactive/payload-plugin-translator [0.19.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.19.0...@focus-reactive/payload-plugin-translator@0.19.1) (2026-12-02)


### Bug Fixes

* **translator:** require a signed-in caller and document access ([2947023](https://github.com/focusreactive/payload-plugins/commit/29470231b7db8aaccd5640a5aca0a8aa4661a7c1))

# @focus-reactive/payload-plugin-translator [0.19.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.18.1...@focus-reactive/payload-plugin-translator@0.19.0) (2026-11-17)


### Features

* **translator:** bring the translation popups in line with the Payload admin ([23a5109](https://github.com/focusreactive/payload-plugins/commit/23a51093bd9c77f384989f1604d397b286916fe6))

# @focus-reactive/payload-plugin-translator [1.0.0-next.9](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@1.0.0-next.8...@focus-reactive/payload-plugin-translator@1.0.0-next.9) (2026-11-06)


* feat!: a locale a run never attempted is not reported as failed ([53cf160](https://github.com/focusreactive/payload-plugins/commit/53cf1607e7e7192cb665e0b081ad7b5ae3abb4f7))
* feat!: a provider's failure reaches a person as a reason, not one generic sentence ([5ce4d40](https://github.com/focusreactive/payload-plugins/commit/5ce4d40227c391cdd82efbac6eeef17b8e67d5cf))
* feat!: every provider receives rich text by container ([082d177](https://github.com/focusreactive/payload-plugins/commit/082d17703a10108a812f74c26117937309f49895))
* feat!: the deprecated provider surface leaves with the major ([6179d08](https://github.com/focusreactive/payload-plugins/commit/6179d0867b55ff8e00f079bb7524fee70cf7ae3f))
* feat!: the OpenAI adapter asks a model, and takes the request body whole ([c21256d](https://github.com/focusreactive/payload-plugins/commit/c21256d75bd9d90e8c7fedd7cd2fc45010bf8208))
* feat!: the port carries segments, and a value may fail on its own ([9e741ac](https://github.com/focusreactive/payload-plugins/commit/9e741ac8fcf1751fb8fcb0709eb65c6ef16ceda4))
* feat!: the provider port takes one request, and failure is thrown ([fd2724a](https://github.com/focusreactive/payload-plugins/commit/fd2724af9729b67a788c4aa2066a46c284055c86))


### BREAKING CHANGES

* `onFailed` no longer fires for a locale a run never attempted;
`onAbandoned` fires instead. A host counting closed locales through `onFailed`
keeps compiling and will see fewer calls.
* `openAIComplete` is now `askOpenAI`, `CompletionFn` is
`AskModel`, `CompletionRequest` is `ModelRequest`, and `OpenAISamplingParams` is
replaced by `OpenAIParams`, which carries the model alongside the sampling
fields. `openAIComplete({ client, model, sampling })` becomes
`askOpenAI({ client, params })`.
* `createOpenAIProvider`, `OpenAITranslationProvider`,
`OpenAIProviderConfig` and `loadOpenAIClient` are removed. Build a provider with
`createTranslationProvider` over `openAIComplete` and a client you construct
yourself. A positional language argument is no longer accepted. `sourceLng` must
name a language; `''` no longer means auto-detect.
* a provider failure that reaches a host through the pipeline is
now a `TranslationFailed` carrying the same `code`, not the provider's own error
class. `error instanceof TranslationProviderError` no longer matches it; the typed
error travels on `cause`.
* a provider no longer receives and returns plain strings. `TranslatableValue`
arrives as `{ kind: "text" }` or `{ kind: "segments" }` and must be answered in the same kind;
`TranslationInput` is `Readonly` and the stage hands over a copy. `ValueFailureCode` lets one value
fail without failing the call. The `experimental.dryRun` option is removed. A provider that returned
a marked string can keep doing so with the exported `encodeSegments`, `decodeSegments`,
`canEncodeSegments` and `inlineMarksInstruction`.
* `TranslationProvider.capabilities` and `TranslationProviderConfig.capabilities` are
removed. A provider now receives every formatted paragraph as one marked string and must return each
mark exactly once; a reply that does not is left in the source language and logged. Step 4 of the
same release gives a provider without a language model a way to translate the pieces on its own.
* a custom `TranslationProvider` implements `translate(input, request)` and reads
the languages from `request.sourceLng` / `request.targetLng`. Returning `null` no longer reports a
failure; throw instead.

# @focus-reactive/payload-plugin-translator [1.0.0-next.8](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@1.0.0-next.7...@focus-reactive/payload-plugin-translator@1.0.0-next.8) (2026-11-01)


### Bug Fixes

* **translator:** translate blocks wired through blockReferences ([55e619a](https://github.com/focusreactive/payload-plugins/commit/55e619a60d757561a568dcd8f5011f7dd1bdc225)), closes [#222](https://github.com/focusreactive/payload-plugins/issues/222)

# @focus-reactive/payload-plugin-translator [1.0.0-next.7](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@1.0.0-next.6...@focus-reactive/payload-plugin-translator@1.0.0-next.7) (2026-10-28)

## @focus-reactive/payload-plugin-translator [0.18.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.18.0...@focus-reactive/payload-plugin-translator@0.18.1) (2026-10-29)


### Bug Fixes

* **translator:** translate blocks wired through blockReferences ([55e619a](https://github.com/focusreactive/payload-plugins/commit/55e619a60d757561a568dcd8f5011f7dd1bdc225)), closes [#222](https://github.com/focusreactive/payload-plugins/issues/222)

# @focus-reactive/payload-plugin-translator [1.0.0-next.6](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@1.0.0-next.5...@focus-reactive/payload-plugin-translator@1.0.0-next.6) (2026-10-26)


* feat!: a request names the fields to translate, not a strategy ([a13052d](https://github.com/focusreactive/payload-plugins/commit/a13052d8a5a5cbc91baaed1458b891ac7678b360))
* feat!: a runner must be able to place its own handles ([93dfeb8](https://github.com/focusreactive/payload-plugins/commit/93dfeb882e51f32a8f375827d0b505c7384f130b))
* feat!: auto-translate loses the strategy option ([1fa6e5d](https://github.com/focusreactive/payload-plugins/commit/1fa6e5d2d61a992101b10010c747588db6f1b2fa))
* feat!: the queue takes only work the rules were asked about ([8d6b18b](https://github.com/focusreactive/payload-plugins/commit/8d6b18bdc50b2973e247240d3a14509ec74ecc82))


### Bug Fixes

* a read that names no reader no longer compiles, and the error wrapper drops its cast ([2baa4e4](https://github.com/focusreactive/payload-plugins/commit/2baa4e4c8bfc16ecf6e4242319f21a2c3c6a7d5f))
* an actor the project cannot name is refused before anything is asked ([40bd9ce](https://github.com/focusreactive/payload-plugins/commit/40bd9ce589a4ca117a9c80e46b5f696e4014f77b))
* the rules are asked about a document, not about one of its languages ([4b00f6e](https://github.com/focusreactive/payload-plugins/commit/4b00f6e7f76384c4838917b1709ca47075c9fca7))


### Features

* a chain module can no longer write the document being translated ([ab0cf12](https://github.com/focusreactive/payload-plugins/commit/ab0cf1256618b7351c7de6dab52314543adca6e0))
* a job is resolved to its document before anyone may touch it ([d15b0d5](https://github.com/focusreactive/payload-plugins/commit/d15b0d5ea47b187c330e52bdb7142a06a2fb7ad5))
* an actor we cannot name stops being read as no actor ([53d3d08](https://github.com/focusreactive/payload-plugins/commit/53d3d08148da04e819131f98c880d091dea31114))
* enqueue asks whether the caller may change each document ([442d480](https://github.com/focusreactive/payload-plugins/commit/442d4802bd86cf129e2cb1fac7254f239568347a))
* provenance answers the drift rule and keeps unsent claims ([7195218](https://github.com/focusreactive/payload-plugins/commit/7195218ac60b8e4b273e86ed1c398330453529ed))
* the admin forms stop asking for a strategy ([1fc96d4](https://github.com/focusreactive/payload-plugins/commit/1fc96d42eed57cc3eddc9afb6713cd5fcc1054cf))
* the conformance suite ships, so a runner author can run it ([7904a46](https://github.com/focusreactive/payload-plugins/commit/7904a46d0105d81ccdbac6b570ed7a917b3fd6f3))
* the guard is asked what the caller wants to do ([1d9fd55](https://github.com/focusreactive/payload-plugins/commit/1d9fd556e76d4e7bf6e445fb9cd38d18ee189089))
* the pipeline is handed the leaves to translate ([1a143e7](https://github.com/focusreactive/payload-plugins/commit/1a143e71cc6327459d005156bef91feaf2f28aa2))
* the run carries one list of filters and one context ([a8cbfdf](https://github.com/focusreactive/payload-plugins/commit/a8cbfdfa43579658919c418239596b379b45dea5))
* two routes ask before they read or spend ([7773aa3](https://github.com/focusreactive/payload-plugins/commit/7773aa3806a2590263ef90618e1745407eea636f))


### BREAKING CHANGES

* `TaskRunner.assignmentsOf` is required. A custom runner
stops compiling until it is added. Its parameter is `readonly JobHandle[]`,
an alias of `string`, so nothing about assignability moves. The `@since`
tag is dropped — `TaskRunner` is not re-exported from `src/index.ts`, only
`TaskRunnerProvider` is. See docs/DEPRECATIONS.md, "one permission
decision point".
* code that calls TaskRunner.enqueue, cancel or run
directly must obtain its argument from one of those paths. Implementing
TaskRunner is unaffected: TypeScript compares method parameters
bivariantly, so a runner declaring the wider types still satisfies the
interface.
* `AutoTranslateStrategy` is no longer exported and
`AutoTranslateConfig.strategy` is removed. A host that set `skip_existing` had
automatic runs that left translated fields alone; those runs now re-translate
whole documents, at full provider cost, over reviewed text. The option is refused
rather than ignored. See docs/DEPRECATIONS.md#the-strategy-leaves-the-run.
* `POST /enqueue` refuses a body still carrying `strategy`,
`selection` or `criteria` with a 400 that names what to send instead. See
docs/DEPRECATIONS.md#the-strategy-leaves-the-run.

# @focus-reactive/payload-plugin-translator [1.0.0-next.5](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@1.0.0-next.4...@focus-reactive/payload-plugin-translator@1.0.0-next.5) (2026-10-23)


* feat!: provenance becomes an ordinary module on a run seam ([17f9c16](https://github.com/focusreactive/payload-plugins/commit/17f9c1623953abbe05d0a9acdb0c224c6dc1d30e)), closes [#198](https://github.com/focusreactive/payload-plugins/issues/198)


### BREAKING CHANGES

* the `levels` plugin option is removed, along with
`documentLevel()`, `collectionLevel()`, `fieldLevel()` and the
`TranslationLevel` type. Replace `levels: [documentLevel(), collectionLevel()]`
with `modules: [documentTranslation()]` and
`components: [translateDocumentControl(), bulkTranslationDashboard()]`;
`levels: [fieldLevel()]` becomes `modules: [fieldTranslation()]`. Both lists are
required and either may be empty — an omitted option used to mean two surfaces
silently, and now fails at boot with the replacement in the message.
See docs/DEPRECATIONS.md for the full table.

# @focus-reactive/payload-plugin-translator [1.0.0-next.4](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@1.0.0-next.3...@focus-reactive/payload-plugin-translator@1.0.0-next.4) (2026-10-22)


### Bug Fixes

* **translator:** the receipt stops guessing who wrote the target text ([d0bc719](https://github.com/focusreactive/payload-plugins/commit/d0bc719b6c6f36d412b88727a0b84e2d585b3ba0)), closes [#198](https://github.com/focusreactive/payload-plugins/issues/198)

# @focus-reactive/payload-plugin-translator [1.0.0-next.3](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@1.0.0-next.2...@focus-reactive/payload-plugin-translator@1.0.0-next.3) (2026-10-21)


### Bug Fixes

* **translator:** record the leaf a run sent and never got back ([69f1bda](https://github.com/focusreactive/payload-plugins/commit/69f1bda205165fa75552e0b8db3306d7c2f96739)), closes [#197](https://github.com/focusreactive/payload-plugins/issues/197)

# @focus-reactive/payload-plugin-translator [1.0.0-next.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@1.0.0-next.1...@focus-reactive/payload-plugin-translator@1.0.0-next.2) (2026-10-19)


### Features

* **translator:** let the provider decide how rich text is translated ([4733046](https://github.com/focusreactive/payload-plugins/commit/47330467ecf0601a1c8666880f87ac820688d99d))


### BREAKING CHANGES

* **translator:** `translatorPlugin({ experimental: { inlineMarks } })` is
removed, and `experimental` with it. Container-granular rich text is now
selected by a provider declaring `capabilities.inlineMarks` — which the bundled
OpenAI provider does. An install that left the setting off or unset while using
such a provider will translate rich text one container at a time after this
upgrade, which can reorder the pieces of a paragraph. To keep the per-node
behaviour, use a provider that does not declare the capability.

# @focus-reactive/payload-plugin-translator [1.0.0-next.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.18.0-next.1...@focus-reactive/payload-plugin-translator@1.0.0-next.1) (2026-10-19)


### Features

* **translator:** remove the names nothing calls ([6db3ca6](https://github.com/focusreactive/payload-plugins/commit/6db3ca6e771b7269f62da07c66de9ae5141a8f46))


### BREAKING CHANGES

* **translator:** `TranslateCollectionPlugin`, `TranslateCollectionPluginConfig`,
`createTranslatePlugin`, `translateKitField` and `TranslateKitFieldConfig` are
removed. Use `translatorPlugin`, `TranslatorPluginConfig`,
`withFieldTranslation` and `FieldTranslationConfig` instead.

# @focus-reactive/payload-plugin-translator [0.18.0-next.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.17.0...@focus-reactive/payload-plugin-translator@0.18.0-next.1) (2026-10-19)

# @focus-reactive/payload-plugin-translator [0.18.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.17.0...@focus-reactive/payload-plugin-translator@0.18.0) (2026-10-22)


### Features

* **translator:** tell the systemPrompt builder what it is translating ([7848a58](https://github.com/focusreactive/payload-plugins/commit/7848a589a6879b3ac8c5c4a4ed34cdfeb0f39657)), closes [#109](https://github.com/focusreactive/payload-plugins/issues/109) [#109](https://github.com/focusreactive/payload-plugins/issues/109)

# @focus-reactive/payload-plugin-translator [0.17.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.16.0...@focus-reactive/payload-plugin-translator@0.17.0) (2026-10-15)


### Bug Fixes

* **translator:** send the status narrowing to the database ([d97fbbd](https://github.com/focusreactive/payload-plugins/commit/d97fbbd8d8c0f095314eb6f69d84220349b876ee)), closes [#123](https://github.com/focusreactive/payload-plugins/issues/123)


### Features

* **translator:** bound the collection panel to work that is happening ([d7bdf58](https://github.com/focusreactive/payload-plugins/commit/d7bdf5863b726362d5e478838ce4a4833fe19a32)), closes [#123](https://github.com/focusreactive/payload-plugins/issues/123)

# @focus-reactive/payload-plugin-translator [0.16.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.15.0...@focus-reactive/payload-plugin-translator@0.16.0) (2026-10-12)


### Bug Fixes

* **translator:** a run that gave up owes a cancellation nothing ([dc4234d](https://github.com/focusreactive/payload-plugins/commit/dc4234dd661ff3f56ae83ca84ec1a964b698c7f8))


### Features

* **translator:** answer an enqueue with the runs it arranged ([d6d17d1](https://github.com/focusreactive/payload-plugins/commit/d6d17d1e0866f5dd52bab7f6bf74e9fdb1391239))
* **translator:** carry the run's handle into the lifecycle callbacks ([4cd0134](https://github.com/focusreactive/payload-plugins/commit/4cd0134d9f513988ecdec3bc3f1ea2919fc21329))
* **translator:** name the document and locale in the collection status ([44d5e3c](https://github.com/focusreactive/payload-plugins/commit/44d5e3cd2537a0c339675c76378928f474a01ae1))
* **translator:** tell the host what a cancellation stops ([fff4668](https://github.com/focusreactive/payload-plugins/commit/fff4668248919fd3540cb131db1117ea6e8e4ba3))

# @focus-reactive/payload-plugin-translator [0.15.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.14.0...@focus-reactive/payload-plugin-translator@0.15.0) (2026-10-05)


### Bug Fixes

* **translator:** make the re-translate button preserve hand edits ([9800ab8](https://github.com/focusreactive/payload-plugins/commit/9800ab8caf8fa7506ee203a1c6fc00c700d12be3))


### Features

* **translator:** keep provenance fingerprints out of the public record type ([e1707a3](https://github.com/focusreactive/payload-plugins/commit/e1707a30e98f09a30505d297ae5fa2df84635d40))
* **translator:** refresh a translation whose source moved, not just an empty one ([d67ca3b](https://github.com/focusreactive/payload-plugins/commit/d67ca3b3f7ca381335248a593148d2bc5f6154c6)), closes [#118](https://github.com/focusreactive/payload-plugins/issues/118)

# @focus-reactive/payload-plugin-translator [0.14.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.13.4...@focus-reactive/payload-plugin-translator@0.14.0) (2026-10-02)


### Bug Fixes

* **translator:** let the error say whether a failure must surface ([4b45c72](https://github.com/focusreactive/payload-plugins/commit/4b45c72d1abc95016616b5ca758a3810609939d6))
* **translator:** stop overriding the host's own read rules ([6f12390](https://github.com/focusreactive/payload-plugins/commit/6f1239028c0367df060e12c7c19d9fa7ece92f26))


### Features

* **translator:** check the host's access rules before writing a translation ([e8f636b](https://github.com/focusreactive/payload-plugins/commit/e8f636bf44d9a01841a714771b240f012d7ed957)), closes [#144](https://github.com/focusreactive/payload-plugins/issues/144)

## @focus-reactive/payload-plugin-translator [0.13.4](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.13.3...@focus-reactive/payload-plugin-translator@0.13.4) (2026-09-25)


### Bug Fixes

* **translator:** give every relative import an explicit ESM path ([ecb8cd0](https://github.com/focusreactive/payload-plugins/commit/ecb8cd0316633e68d2156eb901801401234884f8))

## @focus-reactive/payload-plugin-translator [0.13.3](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.13.2...@focus-reactive/payload-plugin-translator@0.13.3) (2026-09-15)

## @focus-reactive/payload-plugin-translator [0.13.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.13.1...@focus-reactive/payload-plugin-translator@0.13.2) (2026-09-15)


### Bug Fixes

* **translator:** run auto-translate inside the save that triggered it ([0270df4](https://github.com/focusreactive/payload-plugins/commit/0270df420868f976f1d2ee871db64f11d435aa09)), closes [#124](https://github.com/focusreactive/payload-plugins/issues/124)

## @focus-reactive/payload-plugin-translator [0.13.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.13.0...@focus-reactive/payload-plugin-translator@0.13.1) (2026-09-14)


### Bug Fixes

* **translator:** let a manual run lift the debounce it is waiting on ([bde4f6f](https://github.com/focusreactive/payload-plugins/commit/bde4f6fddafa4f472593386a8b371de52f4907f2)), closes [#127](https://github.com/focusreactive/payload-plugins/issues/127)

# @focus-reactive/payload-plugin-translator [0.13.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.12.0...@focus-reactive/payload-plugin-translator@0.13.0) (2026-09-12)


### Bug Fixes

* **translator:** let the per-field control translate rich text by container ([1b9066c](https://github.com/focusreactive/payload-plugins/commit/1b9066cc47a292326179a28082d9203c9a0af3e0))


### Features

* **translator:** name why a per-field translation declined, for code not just for a reader ([5ded8b4](https://github.com/focusreactive/payload-plugins/commit/5ded8b4151f7a8c4a0e1f27076999e9c545b4402))
* **translator:** translate rich text one container at a time, behind a flag ([487d046](https://github.com/focusreactive/payload-plugins/commit/487d046daaf5a813623912e9ea32a7f57a6a0d1b))

# @focus-reactive/payload-plugin-translator [0.12.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.11.5...@focus-reactive/payload-plugin-translator@0.12.0) (2026-09-11)


### Features

* **translator:** default the OpenAI provider to gpt-5.4-mini ([0d76bdc](https://github.com/focusreactive/payload-plugins/commit/0d76bdc6a0b300262bb8c61f1ffa9a7924a65114))
* **translator:** name an unusable model instead of failing generically ([0d6cc04](https://github.com/focusreactive/payload-plugins/commit/0d6cc04a00af280498149303888ee87fd09c71e5))

## @focus-reactive/payload-plugin-translator [0.11.5](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.11.4...@focus-reactive/payload-plugin-translator@0.11.5) (2026-09-11)


### Bug Fixes

* **translator:** translate without modifying the caller's source document ([3269fda](https://github.com/focusreactive/payload-plugins/commit/3269fdac81e9ccb2a55882f28499409d7ce3b8ed))

## @focus-reactive/payload-plugin-translator [0.11.4](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.11.3...@focus-reactive/payload-plugin-translator@0.11.4) (2026-09-10)


### Bug Fixes

* **translator:** extend a document's live job instead of replacing it ([69274e0](https://github.com/focusreactive/payload-plugins/commit/69274e0191e5d05aa967a520016df546a953c25c)), closes [#114](https://github.com/focusreactive/payload-plugins/issues/114)
* **translator:** translate a document's locales in one workflow, not parallel jobs ([3ecc2c8](https://github.com/focusreactive/payload-plugins/commit/3ecc2c893dc4ea6907937ecd958f3154a231af06)), closes [#114](https://github.com/focusreactive/payload-plugins/issues/114)

## @focus-reactive/payload-plugin-translator [0.11.3](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.11.2...@focus-reactive/payload-plugin-translator@0.11.3) (2026-09-04)

## @focus-reactive/payload-plugin-translator [0.11.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.11.1...@focus-reactive/payload-plugin-translator@0.11.2) (2026-09-04)


### Bug Fixes

* **translator:** bound the job scan on enqueue, and stop it deleting finished jobs ([2c92472](https://github.com/focusreactive/payload-plugins/commit/2c92472e224c13c54a0bb4ecdd8afa434078766a)), closes [#122](https://github.com/focusreactive/payload-plugins/issues/122) [#123](https://github.com/focusreactive/payload-plugins/issues/123) [#108](https://github.com/focusreactive/payload-plugins/issues/108)

## @focus-reactive/payload-plugin-translator [0.11.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.11.0...@focus-reactive/payload-plugin-translator@0.11.1) (2026-09-02)


### Bug Fixes

* **translator:** separate translating a locale from publishing it ([29bf09e](https://github.com/focusreactive/payload-plugins/commit/29bf09eeeb9f1e6da32970696ca414133464aeea)), closes [#102](https://github.com/focusreactive/payload-plugins/issues/102) [#116](https://github.com/focusreactive/payload-plugins/issues/116)
* **translator:** take the source from the locale's own current version ([b825c4a](https://github.com/focusreactive/payload-plugins/commit/b825c4a655cead5f7b9f06e9b39fac88b48a407a))

# @focus-reactive/payload-plugin-translator [0.11.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.10.4...@focus-reactive/payload-plugin-translator@0.11.0) (2026-08-28)


### Features

* **translator:** layer the provider stack and lift the OpenAI SDK out of it ([#101](https://github.com/focusreactive/payload-plugins/issues/101)) ([d5595ff](https://github.com/focusreactive/payload-plugins/commit/d5595ff97e1f5ad8f21379eac457e145f8d8c60c)), closes [#99](https://github.com/focusreactive/payload-plugins/issues/99)

## @focus-reactive/payload-plugin-translator [0.10.4](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.10.3...@focus-reactive/payload-plugin-translator@0.10.4) (2026-08-21)

## @focus-reactive/payload-plugin-translator [0.10.3](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.10.2...@focus-reactive/payload-plugin-translator@0.10.3) (2026-07-31)


### Bug Fixes

* **translator:** replace Russian status labels with English ([b47491b](https://github.com/focusreactive/payload-plugins/commit/b47491b49c3bd008fbbb5d2fa627f0a407baffce))

## @focus-reactive/payload-plugin-translator [0.10.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.10.1...@focus-reactive/payload-plugin-translator@0.10.2) (2026-07-31)


### Bug Fixes

* **translator:** de-duplicate translation controls when a level is declared twice ([c283151](https://github.com/focusreactive/payload-plugins/commit/c2831515031375945c093d15492b2018a3d40048))
* **translator:** honor field-level exclude on the single-field translation route ([2ef197e](https://github.com/focusreactive/payload-plugins/commit/2ef197e414faca7d353cdae33dc21e7f36db5bb7))
* **translator:** reject manual enqueue when localization is disabled ([bcc7b9e](https://github.com/focusreactive/payload-plugins/commit/bcc7b9e366dfedc3ba02dd359995a46e0ea77922))

## @focus-reactive/payload-plugin-translator [0.10.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.10.0...@focus-reactive/payload-plugin-translator@0.10.1) (2026-07-29)

# @focus-reactive/payload-plugin-translator [0.10.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.9.2...@focus-reactive/payload-plugin-translator@0.10.0) (2026-07-24)


### Bug Fixes

* **translator:** use array .min(1) so the empty multi default type-checks ([717ec5f](https://github.com/focusreactive/payload-plugins/commit/717ec5f03ce8beaddfd56e666084b78c5f9495f8))


### Features

* **translator:** configurable single/multi target-language selection ([30565ce](https://github.com/focusreactive/payload-plugins/commit/30565ceb3da53347539a8b5fa8dc92054c362c90)), closes [#46](https://github.com/focusreactive/payload-plugins/issues/46)

## @focus-reactive/payload-plugin-translator [0.9.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.9.1...@focus-reactive/payload-plugin-translator@0.9.2) (2026-07-21)

## @focus-reactive/payload-plugin-translator [0.9.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.9.0...@focus-reactive/payload-plugin-translator@0.9.1) (2026-07-21)

# @focus-reactive/payload-plugin-translator [0.9.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.8.2...@focus-reactive/payload-plugin-translator@0.9.0) (2026-07-20)


### Bug Fixes

* **translator:** drop unknown auto-translate locales at config time with a warning ([8148d79](https://github.com/focusreactive/payload-plugins/commit/8148d798e8d9ec40fdb845827f562419b6cdf572))


### Features

* **translator:** auto-translate on source-locale content change ([#51](https://github.com/focusreactive/payload-plugins/issues/51)) ([e5c4a35](https://github.com/focusreactive/payload-plugins/commit/e5c4a351682c13daea3a5601f0cf553cf51d525f))
* **translator:** show an auto-translate indicator in the translation popups ([9128ae7](https://github.com/focusreactive/payload-plugins/commit/9128ae7a81062c3da1c186c352790b64a385039f))

## @focus-reactive/payload-plugin-translator [0.8.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.8.1...@focus-reactive/payload-plugin-translator@0.8.2) (2026-07-15)


### Bug Fixes

* **translator:** keep status rows in a stable source->target order ([b91a296](https://github.com/focusreactive/payload-plugins/commit/b91a2964057786409484a4ec51de230af99120fc))
* **translator:** track concurrent per-locale translations independently ([15788b6](https://github.com/focusreactive/payload-plugins/commit/15788b6fdff3d48c0dc2ff88be68ece3d945094a)), closes [#50](https://github.com/focusreactive/payload-plugins/issues/50)

## @focus-reactive/payload-plugin-translator [0.8.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.8.0...@focus-reactive/payload-plugin-translator@0.8.1) (2026-07-15)

# @focus-reactive/payload-plugin-translator [0.8.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.7.2...@focus-reactive/payload-plugin-translator@0.8.0) (2026-07-14)


### Bug Fixes

* **translator:** don't leak provider error details to the client outside development ([5f63d6d](https://github.com/focusreactive/payload-plugins/commit/5f63d6dbdba8678e0bb41599a03008958c22ac04))


### Features

* **translator:** stale-translation detection with a unified status panel ([d14ab90](https://github.com/focusreactive/payload-plugins/commit/d14ab90da05e5839d459ad8a4cab220aa886e94f))

## @focus-reactive/payload-plugin-translator [0.7.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.7.1...@focus-reactive/payload-plugin-translator@0.7.2) (2026-07-09)


### Bug Fixes

* **translator:** keep block/array id for shared rows to stop source wipe ([c0a49d1](https://github.com/focusreactive/payload-plugins/commit/c0a49d1b036a74dcd70f216e16e9cdc02532b83e))

## @focus-reactive/payload-plugin-translator [0.7.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.7.0...@focus-reactive/payload-plugin-translator@0.7.1) (2026-07-07)

# @focus-reactive/payload-plugin-translator [0.7.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.6.2...@focus-reactive/payload-plugin-translator@0.7.0) (2026-07-07)


### Features

* **translator:** translation provenance & lifecycle events ([#47](https://github.com/focusreactive/payload-plugins/issues/47)) ([#61](https://github.com/focusreactive/payload-plugins/issues/61)) ([ff2dec0](https://github.com/focusreactive/payload-plugins/commit/ff2dec030cf5768e89a36f99f7c509dd37cda4b6)), closes [50/#51](https://github.com/focusreactive/payload-plugins/issues/51) [#50](https://github.com/focusreactive/payload-plugins/issues/50) [49/#50](https://github.com/focusreactive/payload-plugins/issues/50)

## @focus-reactive/payload-plugin-translator [0.6.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.6.1...@focus-reactive/payload-plugin-translator@0.6.2) (2026-07-02)

## @focus-reactive/payload-plugin-translator [0.6.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.6.0...@focus-reactive/payload-plugin-translator@0.6.1) (2026-06-15)

# @focus-reactive/payload-plugin-translator [0.6.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.5.1...@focus-reactive/payload-plugin-translator@0.6.0) (2026-06-15)


### Bug Fixes

* **translator:** guard empty OpenAI choices and expose client timeout/maxRetries ([475540c](https://github.com/focusreactive/payload-plugins/commit/475540c0ba17c12f0f57b0bfe831264824ae0003))
* **translator:** native, muted translate controls (outlined-light + send icon) ([e4cb54e](https://github.com/focusreactive/payload-plugins/commit/e4cb54e19648aed78005a0d978d3edfc70087016))
* **translator:** pair localized blocks/arrays by id across locales ([af1be76](https://github.com/focusreactive/payload-plugins/commit/af1be764bcc91ec702bdf5a6f4e8f83c7ac04c27))


### Features

* **translator:** per-field translation control (field level) ([dd0e52c](https://github.com/focusreactive/payload-plugins/commit/dd0e52cb0291ac7d2a11cf42c06fcb4db4adfdb3))

## @focus-reactive/payload-plugin-translator [0.5.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.5.0...@focus-reactive/payload-plugin-translator@0.5.1) (2026-06-12)


### Bug Fixes

* **translator:** tidy shared UI primitives (Button/Select/Popup) ([19b1f65](https://github.com/focusreactive/payload-plugins/commit/19b1f655fdf2eeebb5b7972b0ed108bb20bf94ac))

# @focus-reactive/payload-plugin-translator [0.5.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.4.0...@focus-reactive/payload-plugin-translator@0.5.0) (2026-06-10)


### Features

* **translator:** add configurable translation levels ([888fb4a](https://github.com/focusreactive/payload-plugins/commit/888fb4a3efbaf16a622be30d0de819219fbfedfc))

# @focus-reactive/payload-plugin-translator [0.4.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.3.0...@focus-reactive/payload-plugin-translator@0.4.0) (2026-06-08)


### Bug Fixes

* **translator:** use ZodError.issues instead of removed .errors (zod v4) ([bcc85f7](https://github.com/focusreactive/payload-plugins/commit/bcc85f7366753169db7402a3fcfa7125e9b74049))


### Features

* **translator:** reliable manual job run + stale-lock recovery ([d61acc5](https://github.com/focusreactive/payload-plugins/commit/d61acc5a7c898a0619f04a970a41a26d05c8fb9d))

# @focus-reactive/payload-plugin-translator [0.3.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.2.1...@focus-reactive/payload-plugin-translator@0.3.0) (2026-06-08)


### Features

* **translator:** make job document references ID-agnostic ([81cb463](https://github.com/focusreactive/payload-plugins/commit/81cb46383ad37eabf1453f7657677c0903fedba4)), closes [docs/DEPRECATIONS.md#jobs-input-collection-field](https://github.com/docs/DEPRECATIONS.md/issues/jobs-input-collection-field)

## @focus-reactive/payload-plugin-translator [0.2.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.2.0...@focus-reactive/payload-plugin-translator@0.2.1) (2026-06-04)


### Bug Fixes

* **translator:** cast zod schema to resolver param type to fix build ([5d4fbe0](https://github.com/focusreactive/payload-plugins/commit/5d4fbe01362224924a63b5ed87234be889ff0c54))

# @focus-reactive/payload-plugin-translator [0.2.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.1.6...@focus-reactive/payload-plugin-translator@0.2.0) (2026-05-25)


### Features

* **cms:** import payload CMS app from cms-kit into monorepo ([f1a423c](https://github.com/focusreactive/payload-plugins/commit/f1a423c65ae39bdeb1e47702637c1cb4b92415e5))


### Reverts

* **format:** undo ultracite mass reformat on existing plugins ([d608685](https://github.com/focusreactive/payload-plugins/commit/d6086859295f006db109fa07acf2020652713a39)), closes [#12](https://github.com/focusreactive/payload-plugins/issues/12)

## @focus-reactive/payload-plugin-translator [0.1.6](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.1.5...@focus-reactive/payload-plugin-translator@0.1.6) (2026-05-12)


### Bug Fixes

* **translator:** work around Payload's broken JSON-where on SQLite for job lookup ([675b34a](https://github.com/focusreactive/payload-plugins/commit/675b34a89563b1d9fb5ef363f18ee9c65d314942))

## @focus-reactive/payload-plugin-translator [0.1.5](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-translator@0.1.4...@focus-reactive/payload-plugin-translator@0.1.5) (2026-05-12)


### Bug Fixes

* **translator:** migrate plugin into payload-plugins monorepo ([9a81362](https://github.com/focusreactive/payload-plugins/commit/9a8136285c7a61600c173922f5d6f24eee689de0))
