interface Options {
  enabled: boolean;
}

type Input = { options: Options };
declare function run(input: Input): void;
export { run };
