"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  ArrowLeft,
  BookOpenText,
  ChevronDown,
  FileText,
  LoaderCircle,
  MessageSquareText,
  RotateCcw,
  Scale,
  SendHorizontal,
} from "lucide-react";

import { AnswerMarkdown } from "@/components/answer-markdown";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useAskDocument, useDocument } from "@/hooks/use-documents";
import { isDocumentReady } from "@/lib/document-status";
import { getErrorMessage } from "@/lib/utils";
import {
  askQuestionFormSchema,
  type AskQuestionFormValues,
} from "@/schemas/document.schema";
import type { DocumentSource } from "@/types/document.types";

type Exchange = {
  id: string;
  question: string;
  status: "pending" | "done" | "error";
  answer?: string;
  sources?: DocumentSource[];
  error?: string;
};

const SUGGESTED_QUESTIONS = [
  "Summarize this document in simple terms.",
  "What are my main obligations under this document?",
  "How can this agreement be terminated?",
  "Are there any penalties, fees or deadlines I should know about?",
];

export default function AskDocumentView({ documentId }: { documentId: string }) {

  const {
    data: document,
    isLoading: isDocumentLoading,
    isError: isDocumentError,
    error: documentError,
  } = useDocument(documentId);
  const { mutate: ask, isPending } = useAskDocument(documentId);

  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const threadEndRef = useRef<HTMLDivElement>(null);

  const {
    register,
    handleSubmit,
    reset,
    setFocus,
    formState: { errors },
  } = useForm<AskQuestionFormValues>({
    resolver: zodResolver(askQuestionFormSchema),
    defaultValues: { question: "" },
  });

  // Keep the newest question/answer in view.
  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [exchanges]);

  function submitQuestion(question: string) {
    const id = crypto.randomUUID();

    setExchanges((prev) => [...prev, { id, question, status: "pending" }]);
    reset({ question: "" });

    ask(
      { question },
      {
        onSuccess: (data) => {
          setExchanges((prev) =>
            prev.map((item) =>
              item.id === id
                ? { ...item, status: "done", answer: data.answer, sources: data.sources }
                : item
            )
          );
        },
        onError: (err) => {
          setExchanges((prev) =>
            prev.map((item) =>
              item.id === id
                ? { ...item, status: "error", error: getErrorMessage(err) }
                : item
            )
          );
        },
        onSettled: () => setFocus("question"),
      }
    );
  }

  function onSubmit(values: AskQuestionFormValues) {
    // One question at a time; the user can keep typing the next one meanwhile.
    if (isPending) return;
    submitQuestion(values.question);
  }

  function retry(exchange: Exchange) {
    setExchanges((prev) => prev.filter((item) => item.id !== exchange.id));
    submitQuestion(exchange.question);
  }

  // ---------- Loading / error / not-ready states ----------

  if (isDocumentLoading) {
    return (
      <div className="mx-auto w-full max-w-4xl space-y-6">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-20 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (isDocumentError || !document) {
    return (
      <StateMessage
        icon={<AlertCircle className="h-6 w-6 text-destructive" />}
        title="Document not available"
        description={getErrorMessage(documentError)}
      />
    );
  }

  const ready = isDocumentReady(document.status);

  if (!ready) {
    return (
      <StateMessage
        icon={<LoaderCircle className="h-6 w-6 text-muted-foreground" />}
        title="This document isn't ready for questions"
        description={`"${document.filename ?? "This document"}" hasn't finished processing. Try uploading it again if this doesn't change.`}
      />
    );
  }

  // ---------- Main view ----------

  return (
    <div className="mx-auto flex min-h-full w-full max-w-4xl flex-col">
      <Link
        href="/documents"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        My documents
      </Link>

      {/* Document header */}
      <header className="mt-4 flex items-start gap-4 rounded-2xl border border-border bg-card p-5">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <FileText className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold tracking-tight">
            {document.filename || "Untitled document"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Ask questions and get answers grounded in this document, with the
            exact passages they came from.
          </p>
        </div>
        <span className="hidden shrink-0 items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-600 sm:inline-flex">
          <MessageSquareText className="h-3.5 w-3.5" />
          Ready
        </span>
      </header>

      {/* Conversation */}
      <section aria-live="polite" className="flex-1 space-y-6 py-8">
        {exchanges.length === 0 ? (
          <div className="flex flex-col items-center py-6 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted">
              <Scale className="h-6 w-6 text-muted-foreground" />
            </div>
            <h2 className="mt-4 font-semibold">What would you like to know?</h2>
            <p className="mt-2 max-w-md text-sm text-muted-foreground">
              Ask in plain language. Try one of these to get started:
            </p>
            <div className="mt-6 grid w-full max-w-2xl gap-3 sm:grid-cols-2">
              {SUGGESTED_QUESTIONS.map((question) => (
                <button
                  key={question}
                  type="button"
                  disabled={isPending}
                  onClick={() => submitQuestion(question)}
                  className="rounded-xl border border-border bg-card p-4 text-left text-sm transition-colors hover:border-primary/50 hover:bg-muted/40 disabled:opacity-50"
                >
                  {question}
                </button>
              ))}
            </div>
          </div>
        ) : (
          exchanges.map((exchange) => (
            <ExchangeView
              key={exchange.id}
              exchange={exchange}
              onRetry={() => retry(exchange)}
              retryDisabled={isPending}
            />
          ))
        )}
        <div ref={threadEndRef} />
      </section>

      {/* Composer */}
      <div className="sticky bottom-0 -mx-1 bg-gradient-to-t from-background via-background to-background/0 px-1 pb-1 pt-6">
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="rounded-2xl border border-border bg-card p-3 shadow-sm focus-within:border-primary/60"
        >
          <label htmlFor="question" className="sr-only">
            Your question
          </label>
          <Textarea
            id="question"
            rows={2}
            placeholder="Ask a question about this document…"
            aria-invalid={!!errors.question}
            className="max-h-48 resize-none border-0 bg-transparent px-1 shadow-none focus-visible:ring-0 dark:bg-transparent"
            {...register("question")}
            onKeyDown={(event) => {
              // Enter sends, Shift+Enter adds a new line.
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                void handleSubmit(onSubmit)();
              }
            }}
          />
          <div className="mt-2 flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              {errors.question ? (
                <span className="text-destructive">{errors.question.message}</span>
              ) : (
                "Enter to send · Shift + Enter for a new line"
              )}
            </p>
            <Button type="submit" size="lg" disabled={isPending} className="px-4">
              {isPending ? (
                <LoaderCircle className="animate-spin" />
              ) : (
                <SendHorizontal />
              )}
              Ask
            </Button>
          </div>
        </form>
        <p className="mt-2 text-center text-[11px] text-muted-foreground">
          Answers are AI-generated from your document and are not legal advice.
        </p>
      </div>
    </div>
  );
}

function ExchangeView({
  exchange,
  onRetry,
  retryDisabled,
}: {
  exchange: Exchange;
  onRetry: () => void;
  retryDisabled: boolean;
}) {
  return (
    <article className="space-y-3">
      {/* Question */}
      <div className="flex justify-end">
        <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-primary px-4 py-3 text-sm text-primary-foreground">
          {exchange.question}
        </p>
      </div>

      {/* Answer */}
      <div className="rounded-2xl rounded-bl-md border border-border bg-card p-5">
        {exchange.status === "pending" && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <LoaderCircle className="h-4 w-4 animate-spin" />
            Reading the relevant passages…
          </div>
        )}

        {exchange.status === "error" && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-2 text-sm text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {exchange.error}
            </p>
            <Button variant="outline" size="lg" onClick={onRetry} disabled={retryDisabled}>
              <RotateCcw />
              Try again
            </Button>
          </div>
        )}

        {exchange.status === "done" && (
          <>
            <AnswerMarkdown>{exchange.answer ?? ""}</AnswerMarkdown>
            {exchange.sources && exchange.sources.length > 0 && (
              <SourceList sources={exchange.sources} />
            )}
          </>
        )}
      </div>
    </article>
  );
}

function SourceList({ sources }: { sources: DocumentSource[] }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="mt-4 border-t border-border pt-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <BookOpenText className="h-3.5 w-3.5" />
        {open ? "Hide" : "Show"} {sources.length}{" "}
        {sources.length === 1 ? "source" : "sources"}
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <ol className="mt-3 space-y-2">
          {sources.map((source) => (
            <li key={source.chunk_id} className="rounded-xl bg-muted/50 p-3">
              <p className="text-xs font-semibold">
                {source.label}
                {source.page_number !== null && (
                  <span className="font-normal text-muted-foreground">
                    {" "}· Page {source.page_number}
                  </span>
                )}
              </p>
              <p className="mt-1.5 line-clamp-6 whitespace-pre-wrap text-xs leading-5 text-muted-foreground">
                {source.text}
              </p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function StateMessage({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center py-16 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted">
        {icon}
      </div>
      <h1 className="mt-4 font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{description}</p>
      <Link
        href="/documents"
        className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to my documents
      </Link>
    </div>
  );
}
