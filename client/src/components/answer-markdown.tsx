import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

/**
 * Renders an AI answer. Images are dropped because the answer is based on
 * uploaded files, which could otherwise make the browser load outside URLs.
 */
export function AnswerMarkdown({ children }: { children: string }) {
  return (
    <div className="space-y-3 break-words text-sm leading-7 [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-4 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold [&_h4]:font-semibold [&_hr]:border-border [&_li]:pl-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:overflow-x-auto [&_table]:block [&_table]:overflow-x-auto [&_td]:border [&_td]:border-border [&_td]:px-3 [&_td]:py-1 [&_th]:border [&_th]:border-border [&_th]:px-3 [&_th]:py-1 [&_th]:text-left [&_ul]:list-disc [&_ul]:pl-5">
      <Markdown remarkPlugins={[remarkGfm]} disallowedElements={["img"]}>
        {children}
      </Markdown>
    </div>
  );
}
