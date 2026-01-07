const fetch = require("node-fetch");
const { logToFile } = require("../utils/logger");

const POLL_INTERVAL = 3000;
const MIN_USD = 100;
const MIN_PRICE = 0.05;
const MAX_PRICE = 0.95;
const TRADE_LIMIT = 1000;
const monitors = new Map();

async function startMarketPolling(channel, input) {
  if (monitors.has(channel.id)) return channel.send("⚠️ Déjà en cours.");

  try {
    const { eventTitle, markets, eventSlug } = await resolveInput(input);
    if (!markets.length) return channel.send("❌ Marché introuvable.");

    const control = { running: true };
    monitors.set(channel.id, control);

    await channel.send(
      `⚡ **Mode Ultra-Performance** : ${markets.length} outcomes surveillés sur **${eventTitle}**`
    );

    let seenTrades = new Set();
    let isReady = false;

    while (control.running) {
      const startTime = Date.now();

      try {
        // EXÉCUTION PARALLÈLE
        const results = await Promise.all(
          markets.map(async (market) => {
            try {
              const res = await fetch(
                `https://data-api.polymarket.com/trades?market=${market.conditionId}&limit=${TRADE_LIMIT}`,
                { headers: { "User-Agent": "Mozilla/5.0" } }
              );
              const trades = res.ok ? await res.json() : [];
              return trades.map((t) => ({ ...t, marketData: market }));
            } catch (e) {
              logToFile("ERROR", "Erreur lors de la récupération des trades", {
                market: market.conditionId,
                msg: e.message,
              });
              return [];
            }
          })
        );

        const allTrades = results
          .flat()
          .sort((a, b) => a.timestamp - b.timestamp);

        for (const trade of allTrades) {
          const tid = trade.transactionHash;
          if (!tid) continue;

          const price = parseFloat(trade.price);
          const amount = parseFloat(trade.size) * price;

          if (!seenTrades.has(tid)) {
            seenTrades.add(tid);

            // On n'envoie que si ce n'est pas le premier tour
            if (isReady) {
              if (
                amount >= MIN_USD &&
                price >= MIN_PRICE &&
                price <= MAX_PRICE
              ) {
                await sendEmbed(channel, trade, eventTitle, eventSlug);
              }
            }
          }
        }

        // Fin du premier cycle
        if (!isReady) {
          isReady = true;
          logToFile("INFO", "Initialisation terminée", {
            eventTitle,
            cached: seenTrades.size,
          });
        }

        if (seenTrades.size > 10000) {
          const latest = Array.from(seenTrades).slice(-5000);
          seenTrades = new Set(latest);
          logToFile("DEBUG", "Nettoyage du cache effectué", { kept: 5000 });
        }
      } catch (err) {
        logToFile("ERROR", "Erreur boucle", { msg: err.message });
      }

      const duration = Date.now() - startTime;
      const waitTime = Math.max(500, POLL_INTERVAL - duration);
      logToFile("DEBUG", "Cycle polling exécuté", {
        eventTitle,
        duration,
        waitTime,
        timestamp: new Date().toISOString(),
      });
      await new Promise((r) => setTimeout(r, waitTime));
    }
  } catch (fatal) {
    logToFile("ERROR", "Erreur fatale", { msg: fatal.message });
    monitors.delete(channel.id);
  }
}

async function resolveInput(input) {
  try {
    let slug = input;
    if (input.includes("polymarket.com")) {
      const match = input.match(/\/(event|market)\/([^?&#]+)/);
      slug = match ? match[2] : input;
    }

    const r = await fetch(
      `https://gamma-api.polymarket.com/events?slug=${slug}`
    );
    const d = await r.json();

    if (d && d[0]) {
      const event = d[0];
      return {
        eventTitle: event.title,
        eventSlug: event.slug,
        markets: event.markets.map((m) => ({
          conditionId: m.conditionId,
          question: m.question || m.groupItemTitle,
        })),
      };
    }

    if (input.startsWith("0x")) {
      return {
        eventTitle: "Marché Unique",
        markets: [{ conditionId: input, question: "Unknown Market" }],
        eventSlug: null,
      };
    }
  } catch (e) {
    logToFile("ERROR", "Erreur dans resolveInput", { msg: e.message });
  }
  return { eventTitle: "", markets: [], eventSlug: null };
}

async function sendEmbed(channel, trade, eventTitle, eventSlug) {
  const side = String(trade.side).toUpperCase();
  const shares = parseFloat(trade.size || 0);
  const pricePerShare = parseFloat(trade.price || 0);
  const totalAmount = shares * pricePerShare;

  const marketLink = eventSlug
    ? `https://polymarket.com/event/${eventSlug}`
    : null;
  const marketTitle = trade.marketData?.question || "Unknown Market";

  const walletAddress = trade.proxyWallet || trade.user || trade.makerAddress;
  const username = trade.name || trade.pseudonym || "Unknown";

  const tradeTime = trade.timestamp || trade.createdAt;
  let tradeDateStr = "?";
  if (tradeTime) {
    let ts = Number(tradeTime);
    if (ts < 1e12) ts = ts * 1000;
    const d = new Date(ts);
    tradeDateStr = d.toLocaleString("fr-FR", { hour12: false });
  }

  const embed = {
    title: `${side === "BUY" ? "🟢" : "🔴"} ${side} Trade Detected`,
    color: side === "BUY" ? 0x00aa00 : 0xaa0000,
    fields: [
      {
        name: "Event",
        value: marketLink ? `[${eventTitle}](${marketLink})` : eventTitle,
        inline: false,
      },
      {
        name: "Market",
        value: marketTitle,
        inline: false,
      },
      {
        name: "Outcome",
        value: trade.outcome || "Unknown",
        inline: true,
      },
      {
        name: "Price",
        value: `${(pricePerShare * 100).toFixed(1)}¢`,
        inline: true,
      },
      {
        name: "Size",
        value: `${shares.toFixed(0)} shares ($${totalAmount.toFixed(2)})`,
        inline: true,
      },
      {
        name: "Heure",
        value: tradeDateStr,
        inline: true,
      },
    ],
    timestamp: new Date().toISOString(),
  };

  if (walletAddress) {
    const shortWallet = `${walletAddress.substring(
      0,
      6
    )}...${walletAddress.substring(walletAddress.length - 4)}`;
    embed.fields.push({
      name: "Trader",
      value: `👤 **${username}**\n🔗 [\`${shortWallet}\`](https://polymarket.com/profile/${walletAddress})`,
      inline: false,
    });
  }

  await channel.send({ embeds: [embed] }).catch((e) => {
    logToFile("ERROR", "Erreur dans sendEmbed", { msg: e.message });
  });
}

function stopMarketPolling(channel) {
  if (monitors.has(channel.id)) {
    monitors.get(channel.id).running = false;
    monitors.delete(channel.id);
    channel.send("🛑 Surveillance arrêtée.");
  }
}

module.exports = { startMarketPolling, stopMarketPolling };
