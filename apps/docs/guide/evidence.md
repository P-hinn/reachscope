# Read the evidence

An observation describes one source location. The same binding may produce several
observations. Line and column numbers start at one and use UTF-16 code units.

| State                | Interpretation                                                           |
| -------------------- | ------------------------------------------------------------------------ |
| DEPENDENCY_DECLARED  | A package manifest lists the dependency and declared range.              |
| IMPORTED             | A module, import, type or forwarded export appears in source.            |
| REFERENCED           | A binding is read, passed around or used as a component.                 |
| STATIC_CALL_OBSERVED | The analyzer resolves the callee of an explicit call or constructor.     |
| NOT_OBSERVED         | The scan found no supporting value use for a declaration or query.       |
| UNKNOWN              | A binding or the available metadata is insufficient for a precise claim. |

For example, consider this code from a hypothetical consumer.

```ts
import { paint as draw } from '@reach-lab/ink';
const preview = draw;
if (false) preview('blue');
['green', 'red'].map(draw);
```

The dead branch has a static call. Passing the function to the array mapper is a
reference. An execution can produce two mapper invocations and no invocation from
the dead branch. The [runtime control](/research) demonstrates this distinction.

The confidence label describes resolution of the source relationship. HIGH is a
static match under the model. MEDIUM is used for inferred component bindings.
LOW marks limited absence evidence. UNKNOWN communicates a gap. These are
qualitative labels, without calibrated probability estimates.

Review diagnostics before drawing conclusions. A declaration with no observed
value reference can still be important through configuration, bundling or indirect use.
