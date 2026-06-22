"use client";

import {
  createContext,
  useContext,
  ReactNode,
  useEffect,
  useState,
  useCallback,
} from "react";
import { useChat as useAIChat } from "@ai-sdk/react";
import { DefaultChatTransport, Message } from "ai";
import { useFileSystem } from "./file-system-context";
import { setHasAnonWork } from "@/lib/anon-work-tracker";

interface ChatContextProps {
  projectId?: string;
  initialMessages?: Message[];
}

interface ChatContextType {
  messages: Message[];
  input: string;
  handleInputChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  handleSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  status: "submitted" | "streaming" | "ready" | "error";
}

const ChatContext = createContext<ChatContextType | undefined>(undefined);
const noopInputChange = (_e: React.ChangeEvent<HTMLTextAreaElement>) => {};
const noopSubmit = (_e: React.FormEvent<HTMLFormElement>) => {};

export function ChatProvider({
  children,
  projectId,
  initialMessages = [],
}: ChatContextProps & { children: ReactNode }) {
  const { fileSystem, handleToolCall } = useFileSystem();

  const {
    messages,
    sendMessage,
    status,
  } = useAIChat({
    transport: new DefaultChatTransport({
      api: "/api/chat",
    }),
    initialMessages,
    onToolCall: ({ toolCall }) => {
      handleToolCall(toolCall);
    },
  });
  const [input, setInput] = useState("");
  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      setInput(e.target.value);
    },
    []
  );
  const handleSubmit = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const trimmedInput = input.trim();
      if (!trimmedInput || status === "submitted" || status === "streaming") {
        return;
      }
      void sendMessage(
        { text: trimmedInput },
        {
          body: {
            files: fileSystem.serialize(),
            projectId,
          },
        }
      );
      setInput("");
    },
    [fileSystem, input, projectId, sendMessage, status]
  );

  // Track anonymous work
  useEffect(() => {
    if (!projectId && messages.length > 0) {
      setHasAnonWork(messages, fileSystem.serialize());
    }
  }, [messages, fileSystem, projectId]);

  return (
    <ChatContext.Provider
      value={{
        messages,
        input: input ?? "",
        handleInputChange: handleInputChange ?? noopInputChange,
        handleSubmit: handleSubmit ?? noopSubmit,
        status,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
}

export function useChat() {
  const context = useContext(ChatContext);
  if (context === undefined) {
    throw new Error("useChat must be used within a ChatProvider");
  }
  return context;
}