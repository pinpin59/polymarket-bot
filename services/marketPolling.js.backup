const fetch = require("node-fetch");
const { logToFile } = require("../utils/logger");

// CONFIGURATION PRO
const POLL_INTERVAL = 2000; // 2 secondes pour tout scanner
const MIN_USD = 1;
const MIN_PRICE = 0.05; // Ignore en dessous de 5%
const MAX_PRICE = 0.95; // Ignore au dessus de 95%
const TRADE_LIMIT = 100;
const monitors = new Map();

async function startMarketPolling(channel, input) {
  const callStack = new Error().stack;
  logToFile("DEBUG", "🔍 startMarketPolling appelée", {
    channelId: channel.id,
    hasMonitor: monitors.has(channel.id),
    input,
    stack: callStack.split("\n").slice(1, 4).join("\n"),
  });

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
    // On ne notifie rien au premier cycle, mais on stocke tous les hashes vus
    let firstPoll = true;
    const initTimestamp = Date.now(); // Timestamp du démarrage pour ignorer tous les trades antérieurs

    while (control.running) {
      const startTime = Date.now();

      try {
        // EXÉCUTION PARALLÈLE : On lance toutes les requêtes en même temps
        const results = await Promise.all(
          markets.map(async (market) => {
            try {
              const res = await fetch(
                `https://data-api.polymarket.com/trades?market=${market.conditionId}&limit=${TRADE_LIMIT}`,
                {
                  headers: { "User-Agent": "Mozilla/5.0" },
                }
              );
              const trades = res.ok ? await res.json() : [];
              // Ajouter les infos du market à chaque trade
              return trades.map((t) => ({ ...t, marketData: market }));
            } catch (e) {
              return [];
            }
          })
        );

        // Traitement des résultats
        const allTrades = results
          .flat()
          .sort((a, b) => a.timestamp - b.timestamp);

        for (const trade of allTrades) {
          const tid = trade.transactionHash;

          // IGNORER si pas de hash (sinon bug de duplication)
          if (!tid) {
            logToFile("WARN", "Trade sans transactionHash ignoré", {
              trade: JSON.stringify(trade).substring(0, 100),
            });
            continue;
          }

          const price = parseFloat(trade.price);
          const amount = parseFloat(trade.size) * price;
          let tradeTs = Number(trade.timestamp || trade.createdAt || 0);
          if (tradeTs && tradeTs < 1e12) tradeTs = tradeTs * 1000;

          // Premier cycle : on stocke tous les hashes vus, mais on ne notifie rien
          if (firstPoll) {
            seenTrades.add(tid);
            continue;
          }

          // Cycles suivants : on notifie tout trade jamais vu ET postérieur à l'heure de démarrage
          if (!seenTrades.has(tid)) {
            seenTrades.add(tid);

            if (isReady && tradeTs >= initTimestamp) {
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
        if (firstPoll) {
          firstPoll = false;
          logToFile(
            "INFO",
            "Premier poll : tous les hashes stockés, aucune notif envoyée",
            {
              eventTitle,
              tradesInitial: allTrades.length,
            }
          );
        }

        if (!isReady) {
          isReady = true;
          logToFile("INFO", "Initialisation terminée", {
            eventTitle,
            tradesCached: seenTrades.size,
          });
        }

        // Gestion RAM (Garder les 1000 derniers hashs)
        if (seenTrades.size > 2000) {
          const array = Array.from(seenTrades).slice(-1000);
          seenTrades = new Set(array);
          logToFile("DEBUG", "RAM nettoyée", {
            kept: seenTrades.size,
          });
        }
      } catch (err) {
        logToFile("ERROR", "Erreur boucle", { msg: err.message });
      }

      const duration = Date.now() - startTime;
      logToFile("DEBUG", "Cycle terminé", {
        duration: `${duration}ms`,
        outcomes: markets.length,
      });

      // On ajuste la pause pour rester sur un rythme de POLL_INTERVAL
      const waitTime = Math.max(0, POLL_INTERVAL - duration);
      await new Promise((r) => setTimeout(r, waitTime));
    }
  } catch (fatal) {
    logToFile("ERROR", "Erreur fatale", { msg: fatal.message });
    monitors.delete(channel.id);
  }
}

async function resolveInput(input) {
  let slug = input;
  if (input.includes("polymarket.com")) {
    const match = input.match(/\/(event|market)\/([^?&#]+)/);
    slug = match ? match[2] : input;
  }

  // On utilise Gamma pour avoir tous les marchés d'un coup
  const r = await fetch(`https://gamma-api.polymarket.com/events?slug=${slug}`);
  const d = await r.json();

  if (d && d[0]) {
    const event = d[0];
    const markets = event.markets.map((m) => ({
      conditionId: m.conditionId,
      question: m.question || m.groupItemTitle,
      eventTitle: event.title,
    }));
    return {
      eventTitle: event.title,
      eventSlug: event.slug,
      markets: markets,
    };
  }

  // Fallback ConditionId unique
  if (input.startsWith("0x")) {
    return {
      eventTitle: "Marché Unique",
      markets: [
        {
          conditionId: input,
          question: "Unknown Market",
          eventTitle: "Marché Unique",
        },
      ],
      eventSlug: null,
    };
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

  // L'API peut retourner le wallet dans plusieurs champs
  const walletAddress = trade.proxyWallet || trade.user || trade.makerAddress;
  const username = trade.name || trade.pseudonym || "Unknown";

  const tradeTime = trade.timestamp || trade.createdAt;
  let tradeDateStr = "?";
  if (tradeTime) {
    let ts = Number(tradeTime);
    if (ts < 1e12) ts = ts * 1000; // seconds → ms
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

  // Ajouter le trader si disponible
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

  await channel.send({ embeds: [embed] }).catch(() => {});
}

function stopMarketPolling(channel) {
  if (monitors.has(channel.id)) {
    monitors.get(channel.id).running = false;
    monitors.delete(channel.id);
    channel.send("🛑 Surveillance arrêtée.");
  }
}

module.exports = { startMarketPolling, stopMarketPolling };
