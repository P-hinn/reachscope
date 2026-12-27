import { render, reset } from './bridge';

export function View() {
  const panel = { actions: { render } };
  const { actions: { render: paint } } = panel;
  return <button onClick={reset}>{paint('navy')}</button>;
}
