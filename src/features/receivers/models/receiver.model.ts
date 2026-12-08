export interface Receiver {
  bank: string;
  accountNo: string;
  accountName: string;
}

export interface ReceiverAccount extends Receiver {
  id: number;
  merchantId: number;
  label: string;
  isPrimary: boolean;
  active: boolean;
}
