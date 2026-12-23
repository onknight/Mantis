# Contributing to Mantis

Thanks for your interest in Mantis! It's a small project run by Onknight Studios, so the best way to get in touch is by email.

**Email:** [onknightstudio@cogeco.ca](mailto:onknightstudio@cogeco.ca), with **Mantis 2.0** in the subject line.

## Reporting bugs and ideas

- **Bugs:** open an issue on GitHub (the **Issues** tab), or email me. Say what you did, what you expected, and what happened instead. A screenshot and your Mantis version (bottom-right corner of the page) help a lot.
- **Ideas:** suggestions are welcome by issue or email.
- **Questions about using Mantis:** check the [Mantis User Manual](Mantis-Manual.md) first.

## Pull Requests

Pull requests (PRs) are welcome. To give yours the best chance:

- Talk to me first (an issue or an email) before starting anything big.
- Fix one thing per PR. Send separate changes separately.
- Explain what your PR does and why.
- Test it on Windows before you send it.
- Match the style of the code around your change (see below).
- Understand every line you submit, and be ready to answer questions about it.

## Git

If you're new to git:

- [GitHub Desktop](https://github.com/apps/desktop) is a friendly way to manage your changes.
- Always look over your changes before committing.
- Work on a branch, not on `master`.

## C#

Contributing to the C# server code, or writing an extension? I recommend Visual Studio 2022 as the optimal IDE for this. Follow standard C# formatting rules. Look at existing code if in doubt. We use a modern C# Syntax.

All functions, fields, properties, should have `///` XML doc comments.

## JavaScript

Contributing to the JS webcode, or writing an extension that uses it? Use any editor of your choice, VS Code is sufficient. Follow mostly the standard JS formatting rules, but look at the existing code. Notable deviations from norm include:
- always `let` never `const`
- when all else is equal, stick to simpler syntax. For example use `==` unless `===` is logically required. Stick to standard `for (...)` instead of `arr.forEach`, etc.
- `async` is fine in new code, but much of the older code uses callbacks. Match the code around you.

All code under the class-based systems should have `/**` doc comments atop classes and functions.

For the most part, when contributing, simply match the style of the area you're in.

Mantis's own code lives mostly in `src/wwwroot/js/mantis.js`, `src/wwwroot/css/mantis.css` and `src/WebAPI/MantisAPI.cs`.

## Languages

Mantis is translated into 15 languages. To improve one, edit `languages/(language-code).json`. English (`languages/en.json`) is the source that every other language is translated from.

## AI-written code

Using AI tools is fine; Mantis itself was built with their help. Whatever tools you use, you're responsible for your PR: test it, make sure it follows the style above, and make sure you understand it.

## Where Mantis comes from

Mantis started as a fork of [SwarmUI](https://github.com/mcmonkeyprojects/SwarmUI) by Alex "mcmonkey" Goodwin and its contributors, and it's still built on SwarmUI's code. Please report problems with Mantis here, not to the SwarmUI project.

# Legal

By submitting a contribution to this repo, you agree that it is licensed under the MIT License (see [LICENSE.txt](/LICENSE.txt)), and you grant Onknight Studios a perpetual, worldwide, non-exclusive, royalty-free, irrevocable licence to use, copy, modify and distribute your contribution, including in future versions of Mantis.
