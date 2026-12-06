import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY;

const PLUGGY_CLIENT_ID = process.env.PLUGGY_CLIENT_ID;
const PLUGGY_CLIENT_SECRET = process.env.PLUGGY_CLIENT_SECRET;
const PLUGGY_ITEM_ID = process.env.PLUGGY_ITEM_ID;

const COUPLE_ID = process.env.COUPLE_ID;
const BANK_CONNECTION_ID = process.env.BANK_CONNECTION_ID;

const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY);

async function getPluggyApiKey() {
  const res = await fetch("https://api.pluggy.ai/auth", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      clientId: PLUGGY_CLIENT_ID,
      clientSecret: PLUGGY_CLIENT_SECRET,
    }),
  });
  if (!res.ok) throw new Error(`Auth Pluggy falhou: ${res.status}`);
  const data = await res.json();
  return data.apiKey;
}

async function getAccounts(apiKey, itemId) {
  const res = await fetch(`https://api.pluggy.ai/accounts?itemId=${itemId}`, {
    headers: { "X-API-KEY": apiKey },
  });
  if (!res.ok) throw new Error(`Accounts Pluggy falhou: ${res.status}`);
  const data = await res.json();
  return data.results ?? [];
}

async function getTransactions(apiKey, accountId) {
  const res = await fetch(
    `https://api.pluggy.ai/v2/transactions?accountId=${accountId}`,
    { headers: { "X-API-KEY": apiKey } }
  );
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Transactions Pluggy falhou (${res.status}): ${body}`);
  }
  const data = await res.json();
  return data.results ?? [];
}

async function run() {
  const apiKey = await getPluggyApiKey();
  const accounts = await getAccounts(apiKey, PLUGGY_ITEM_ID);

  const rows = [];
  for (const acc of accounts) {
    const txs = await getTransactions(apiKey, acc.id);
    for (const tx of txs) {
      rows.push({
        couple_id: COUPLE_ID,
        bank_connection_id: BANK_CONNECTION_ID,
        pluggy_transaction_id: tx.id,
        description: tx.description ?? tx.descriptionRaw ?? "Sem descrição",
        amount: tx.amount,
        transaction_date: tx.date,
        category: tx.category ?? null,
        raw_payload: tx,
      });
    }
  }

  if (rows.length === 0) {
    console.log("Nenhuma transação encontrada.");
    return;
  }

  const { data, error } = await supabase
    .from("transactions")
    .upsert(rows, { onConflict: "pluggy_transaction_id" })
    .select("id");

  if (error) throw error;
  console.log(`Sincronizadas ${data.length} transações com sucesso.`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});