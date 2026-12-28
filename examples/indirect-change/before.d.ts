interface Options {
  enabled: string;
}

type Input = { options: Options };
declare function run(input: Input): void;
export { run };
