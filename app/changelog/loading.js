import LoadingPorApp from "@/components/LoadingPorApp";

// V139: con el color del app de donde vienes (?desde=); sin eso, App Interno.
export default function Loading() {
  return <LoadingPorApp porDefecto="interno" />;
}
