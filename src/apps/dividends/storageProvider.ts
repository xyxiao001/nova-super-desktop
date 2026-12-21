import { createLocalStorageProvider } from "../../platform/storage/providers/localSettings";

export default createLocalStorageProvider(
  "dividends",
  "攒股收息",
  5.5,
  () => "本机账户、持仓和税率设置",
);
