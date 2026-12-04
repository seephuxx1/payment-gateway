"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { bankChatName } from "@/features/banks";

interface ReceiverBankState {
  bank: string;
  setBank: (bank: string) => void;
}

const ReceiverBankContext = createContext<ReceiverBankState>({ bank: "", setBank: () => {} });

export function ReceiverBankProvider({ initialBank, children }: { initialBank: string; children: ReactNode }) {
  const [bank, setBank] = useState(initialBank);
  return <ReceiverBankContext.Provider value={{ bank, setBank }}>{children}</ReceiverBankContext.Provider>;
}

export function useReceiverBank(): ReceiverBankState {
  return useContext(ReceiverBankContext);
}

export function LineChatGuide() {
  const { bank } = useReceiverBank();
  return (
    <li>
      คลิกแชต <b>{bankChatName(bank)}</b> พิมพ์ค้นหา <code>getRecentMessagesV2</code>
    </li>
  );
}
