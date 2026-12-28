import type { CompilerOptions } from 'vue/compiler-sfc';

type NodeTransform = NonNullable<CompilerOptions['nodeTransforms']>[number];
const searchBox = /[/\\]theme-default[/\\]components[/\\]VPLocalSearchBox\.vue$/;

// VitePress 1.6 marks the focus-trapped search dialog as a button and wraps
// focusable result links in options. Keep its events and focus handling.
// Remove this adapter when the upstream markup passes pnpm test:docs.
export const searchSemantics: NodeTransform = (node, { filename }) => {
  if (!('tag' in node) || !searchBox.test(filename)) return;
  const name = (prop: (typeof node.props)[number]) =>
    'arg' in prop && prop.arg && 'content' in prop.arg ? prop.arg.content : prop.name;

  // The key names are part of the visible instructions. A plain kbd element
  // cannot take an accessible name, so keep the translations as tooltips.
  if (node.tag === 'kbd') {
    const label = node.props.find((prop) => name(prop) === 'aria-label');
    if (label && 'arg' in label && label.arg && 'content' in label.arg) label.arg.content = 'title';
    return;
  }
  const role = node.props.find((prop) => prop.name === 'role');
  if (!role || !('value' in role) || !role.value) return;
  if (node.tag === 'div' && role.value.content === 'button') {
    role.value.content = 'dialog';
    const expanded = node.props.find((prop) => prop.name === 'aria-expanded');
    if (expanded) expanded.name = 'aria-modal';
    node.props = node.props.filter((prop) => !['aria-owns', 'aria-haspopup'].includes(name(prop)));
  }
  if (node.tag === 'li' && role.value.content === 'option') {
    const link = node.children.find((child) => 'tag' in child && child.tag === 'a');
    if (!link || !('tag' in link)) return;
    const attributes = node.props.filter((prop) => ['id', 'aria-selected'].includes(name(prop)));
    node.props = node.props.filter((prop) => !attributes.includes(prop));
    link.props = link.props.filter((prop) => name(prop) !== 'aria-label');
    link.props.push(...attributes, { ...role, value: { ...role.value } });
    role.value.content = 'presentation';
  }
};
