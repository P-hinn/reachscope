# ADR 3 · Static compiler host

A virtual POSIX tree serves all compiler reads. No default libraries, ambient package
discovery, target installations, plugins, generated JavaScript or filesystem writes.
Resolve local modules with the Compiler API, then use checker declarations and
explicit forwarding edges. This recovers import names even for absent packages.

Discovery ignores hidden paths, symlinks, common generated directories, vendor and
node_modules. Files larger than 8 MiB produce diagnostics. Roots include all discovered
source files. Config includes choose settings, without removing other sources from
the inventory. Nearest directories win. In a directory, apply base, default, then
specialized configs in lexical order. This deterministic precedence does not model
all possible builds. Bundler resolution and a single program are used throughout.
Workspace package entries use source, types, module, main and conventional index
paths. Conditional exports and bundler-injected aliases remain incomplete.

Imports, references and call sites are separate observations. A parameter shadowing
a library is local. Constant aliases may resolve, mutable bindings and calls on
factory results may be unknown. Arbitrary heap mutation, eval, proxy effects,
indirect dispatch and control-flow reachability remain outside the analysis.
A NOT_OBSERVED declaration is a scan-wide coverage note with a low confidence label.
