import { Hono } from "hono";
import { InteractionResponseFlags, InteractionResponseType, InteractionType, verifyKey } from "discord-interactions";
import { commands } from "./commands";
import type { Command, DiscordInteraction } from "../types";
import { renderPrivacyPage, renderTermsPage } from "./legal";
import { renderLandingPage } from "./landing";
import { fetchStatuses, buildStatusPage, incrementCommandStatistic } from "./utils";
import { EMBEDS } from "./embeds";

const app = new Hono<{ Bindings: Env }>();

const addTimingFooter = <T extends object>(data: T, start: number): T => {
  const { embeds } = data as { embeds?: object[] };
  if (!Array.isArray(embeds)) return data;
  const text = `Processed in ${Date.now() - start}ms.`;
  return { ...data, embeds: embeds.map((embed) => ({ ...embed, footer: { text } })) };
};

const updateCommandResponse = async (command: Command, interaction: DiscordInteraction, env: Env): Promise<void> => {
  const start = Date.now();
  const rawData = await Promise.resolve(command.execute(interaction, env))
    .then((result) => result.data ?? { content: "An error occurred. Please try again." })
    .catch(() => {
      console.error(`/${command.name} failed`);
      return { content: "An error occurred. Please try again." };
    });
  const data = addTimingFooter(rawData, start);

  try {
    const response = await fetch(
      `https://discord.com/api/v10/webhooks/${env.DISCORD_APPLICATION_ID}/${interaction.token}/messages/@original`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      },
    );
    if (!response.ok) console.error(`/${command.name} response could not be updated`);
  } catch {
    console.error(`/${command.name} response could not be updated`);
  }
};

app.get("/", (c) => c.html(renderLandingPage(c.env.DISCORD_APPLICATION_ID)));
app.get("/legal/privacy", (c) => c.html(renderPrivacyPage()));
app.get("/legal/terms", (c) => c.html(renderTermsPage()));

app.post("/interactions", async (c) => {
  const signature = c.req.header("x-signature-ed25519");
  const timestamp = c.req.header("x-signature-timestamp");
  const body = await c.req.text();

  if (!signature || !timestamp) {
    console.warn("Received interaction request missing signature headers");
    return c.text("Bad request signature", 401);
  }

  const isValid = await verifyKey(body, signature, timestamp, c.env.DISCORD_PUBLIC_KEY);
  if (!isValid) {
    console.warn("Invalid interaction request signature");
    return c.text("Bad request signature", 401);
  }

  const interaction: DiscordInteraction = JSON.parse(body);

  if (interaction.type === InteractionType.APPLICATION_COMMAND && interaction.data) {
    const commandName = interaction.data.name;
    const command = commands[commandName];

    if (command) {
      c.executionCtx.waitUntil(incrementCommandStatistic(c.env, commandName));
      c.executionCtx.waitUntil(updateCommandResponse(command, interaction, c.env));
      const isPrivate = interaction.data.options?.some((option) => option.name === "private" && option.value === true);
      return c.json({
        type: InteractionResponseType.DEFERRED_CHANNEL_MESSAGE_WITH_SOURCE,
        ...(isPrivate ? { data: { flags: InteractionResponseFlags.EPHEMERAL } } : {}),
      });
    }

    console.warn(`Received unknown command /${commandName}`);
    return c.json({
      type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
      data: { content: "Unknown command" },
    });
  }

  if (interaction.type === InteractionType.MESSAGE_COMPONENT) {
    if (interaction.data?.custom_id?.startsWith("status:")) {
      const group = interaction.data.custom_id.slice("status:".length);
      const start = Date.now();
      try {
        const statuses = await fetchStatuses();
        return c.json({
          type: InteractionResponseType.UPDATE_MESSAGE,
          data: addTimingFooter(buildStatusPage(statuses, group), start),
        });
      } catch {
        console.error("Status request failed");
        return c.json({
          type: InteractionResponseType.UPDATE_MESSAGE,
          data: addTimingFooter({ embeds: [EMBEDS.STATUSHINT], components: [] }, start),
        });
      }
    }

    console.warn(`Received unknown component custom_id '${interaction.data?.custom_id}'`);
    return c.json({ type: InteractionResponseType.DEFERRED_UPDATE_MESSAGE });
  }

  console.warn(`Unhandled interaction type ${interaction.type}`);
  return c.text("Unknown interaction type", 400);
});

export default app;
