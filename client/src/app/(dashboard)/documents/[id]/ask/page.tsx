import AskDocumentView from "./ask-document-view";

// The document id is only known at request time, and the shared dashboard
// layout reads usePathname(), so this route renders per request instead of
// being prerendered. See node_modules/next/dist/docs/01-app/02-guides/building.md
export const instant = false;

export default async function AskDocumentPage(props: PageProps<"/documents/[id]/ask">) {
  const { id } = await props.params;

  return <AskDocumentView documentId={id} />;
}
