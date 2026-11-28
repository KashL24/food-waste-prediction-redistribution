export default function Pill({ v }: { v: string }) {
  return <span className={"pill p-" + v.toLowerCase()}>{v.replace("_", " ")}</span>;
}
