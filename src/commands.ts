import { InteractionResponseType } from "discord-interactions";
import {
  getProfile,
  getProfiles,
  getSession,
  dashUUID,
  undashUUID,
  UUIDToIntArray,
  validatePlayer,
  validateUUID,
  fetchStatuses,
  orderGroups,
  buildStatusPage,
  getCommandStatistics,
} from "./utils";
import { EMBEDS } from "./embeds";
import { COMPONENTS } from "./components";
import type { Command, CommandOption } from "../types";

const privateOption: CommandOption = {
  type: 5,
  name: "private",
  description: "Only show the response to you",
  required: false,
};

const getOptionValue = (interaction: Parameters<Command["execute"]>[0], name: string): string => {
  const value = interaction.data?.options?.find((option) => option.name === name)?.value;
  return typeof value === "string" ? value.trim() : "";
};

const invalidInputResponse = () => ({
  type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
  data: { embeds: [EMBEDS.INVALID_INPUT] },
});

const csvCell = (value: string): string => {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};

export const uuidCommand: Command = {
  name: "uuid",
  description: "Convert a Minecraft Username to its UUID",
  options: [
    {
      type: 3,
      name: "username",
      description: "Minecraft Username",
      required: true,
    },
    privateOption,
  ],
  execute: async (interaction) => {
    const player = getOptionValue(interaction, "username");
    if (!validatePlayer(player)) return invalidInputResponse();
    console.log(`[uuid] Looking up profile for '${player}'`);
    try {
      const profile = await getProfile(player);
      if (profile) {
        console.log(`[uuid] Found profile '${profile.username}' (${profile.UUID})`);
        return {
          type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
          data: {
            embeds: [EMBEDS.PROFILE(profile)],
            components: [COMPONENTS.PROFILE(profile)],
          },
        };
      }
      console.log(`[uuid] Player '${player}' not found.`);
      return {
        type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
        data: {
          embeds: [EMBEDS.NOT_FOUND],
        },
      };
    } catch (err) {
      console.error(`[uuid] Failed to fetch profile: ${err instanceof Error ? err.message : String(err)}`);
      return {
        type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
        data: {
          embeds: [EMBEDS.API_ERROR],
        },
      };
    }
  },
};

export const usernameCommand: Command = {
  name: "username",
  description: "Convert a Minecraft UUID to its Username",
  options: [
    {
      type: 3,
      name: "uuid",
      description: "Minecraft UUID",
      required: true,
    },
    privateOption,
  ],
  execute: async (interaction) => {
    const player = getOptionValue(interaction, "uuid");
    if (!validatePlayer(player)) return invalidInputResponse();
    console.log(`[username] Looking up profile for '${player}'`);
    try {
      const profile = await getProfile(player);
      if (profile) {
        console.log(`[username] Found profile '${profile.username}' (${profile.UUID})`);
        return {
          type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
          data: {
            embeds: [EMBEDS.PROFILE(profile)],
            components: [COMPONENTS.PROFILE(profile)],
          },
        };
      }
      console.log(`[username] Player '${player}' not found.`);
      return {
        type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
        data: {
          embeds: [EMBEDS.NOT_FOUND],
        },
      };
    } catch (err) {
      console.error(`[username] Failed to fetch session profile: ${err instanceof Error ? err.message : String(err)}`);
      return {
        type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
        data: {
          embeds: [EMBEDS.API_ERROR],
        },
      };
    }
  },
};

export const profileCommand: Command = {
  name: "profile",
  description: "Look up a Profile by Username or UUID",
  options: [
    {
      type: 3,
      name: "player",
      description: "Minecraft Username or UUID",
      required: true,
    },
    privateOption,
  ],
  execute: async (interaction) => {
    const rawPlayer = getOptionValue(interaction, "player");
    if (!validatePlayer(rawPlayer)) return invalidInputResponse();
    const player = rawPlayer.replaceAll("-", "");
    console.log(`[profile] Looking up profile for '${player}'`);
    try {
      const profile = await getProfile(player);
      if (profile) {
        console.log(`[profile] Found profile '${profile.username}' (${profile.UUID})`);
        return {
          type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
          data: {
            embeds: [EMBEDS.PROFILE(profile)],
            components: [COMPONENTS.PROFILE(profile)],
          },
        };
      }
      console.log(`[profile] Player '${player}' not found.`);
      return {
        type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
        data: {
          embeds: [EMBEDS.NOT_FOUND],
        },
      };
    } catch (err) {
      console.error(`[profile] Failed to fetch profile: ${err instanceof Error ? err.message : String(err)}`);
      return {
        type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
        data: {
          embeds: [EMBEDS.API_ERROR],
        },
      };
    }
  },
};

export const convertCommand: Command = {
  name: "convert",
  description: "Convert multiple Minecraft Usernames or UUIDs",
  options: [
    {
      type: 3,
      name: "players",
      description: "Usernames or UUIDs separated by commas or spaces",
      required: true,
    },
    {
      type: 3,
      name: "uuid_format",
      description: "UUID Format",
      required: false,
      choices: [
        { name: "Undashed", value: "undashed" },
        { name: "Dashed", value: "dashed" },
        { name: "IntArray", value: "intarray" },
      ],
    },
    privateOption,
  ],
  execute: async (interaction) => {
    const seenPlayers = new Set<string>();
    const players = getOptionValue(interaction, "players")
      .split(/[\s,]+/)
      .filter((player) => {
        if (!player) return false;
        if (!validatePlayer(player)) return true;
        const key = (validateUUID(player) ? undashUUID(player) : player).toLowerCase();
        if (seenPlayers.has(key)) return false;
        seenPlayers.add(key);
        return true;
      });
    if (!players.length) return invalidInputResponse();
    const format = interaction.data?.options?.find((option) => option.name === "uuid_format")?.value ?? "undashed";
    if (format !== "undashed" && format !== "dashed" && format !== "intarray") {
      return {
        type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
        data: { content: "Invalid UUID Format. Choose Undashed, Dashed, or IntArray." },
      };
    }

    const validPlayers = players.filter(validatePlayer);
    const profilesByPlayer = new Map<string, { UUID: string; username: string }>();
    let lookupFailed = false;
    if (validPlayers.length) {
      try {
        const profiles = await getProfiles(validPlayers);
        for (const profile of profiles) {
          profilesByPlayer.set(profile.username.toLowerCase(), profile);
          profilesByPlayer.set(undashUUID(profile.UUID).toLowerCase(), profile);
        }
      } catch (err) {
        console.error(`[convert] Failed to fetch profiles: ${err instanceof Error ? err.message : String(err)}`);
        lookupFailed = true;
      }
    }

    const seenProfiles = new Set<string>();
    const lines = players.flatMap((player) => {
      if (!validatePlayer(player)) return [[player, "Invalid Input"]];
      if (lookupFailed) return [[player, "Error"]];
      const profile = profilesByPlayer.get(undashUUID(player).toLowerCase());
      if (!profile) return [[player, "Not Found"]];
      const profileKey = undashUUID(profile.UUID).toLowerCase();
      if (seenProfiles.has(profileKey)) return [];
      seenProfiles.add(profileKey);
      const uuid =
        format === "dashed"
          ? dashUUID(profile.UUID)
          : format === "intarray"
            ? `[I;${UUIDToIntArray(profile.UUID).join(",")}]`
            : undashUUID(profile.UUID);
      return [[profile.username, uuid]];
    });
    const list = ["Username,UUID", ...lines.map((line) => line.map(csvCell).join(","))].join("\r\n");
    if (lines.length <= 10 && list.length + 8 <= 4096 && !list.includes("`")) {
      return {
        type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
        data: {
          allowed_mentions: { parse: [] },
          embeds: [
            {
              title: "Minecraft Profiles",
              description: `\`\`\`\n${list}\n\`\`\``,
              color: 0xa67996,
            },
          ],
        },
      };
    }
    return {
      type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
      data: { content: "Result:", allowed_mentions: { parse: [] } },
      attachment: {
        filename: `mowojang-result-${Math.floor(Date.now() / 1000)}.csv`,
        content: list,
        contentType: "text/csv;charset=utf-8",
      },
    };
  },
};

export const sessionCommand: Command = {
  name: "session",
  description: "Look up a Session Profile including skin and cape by Username or UUID",
  options: [
    {
      type: 3,
      name: "player",
      description: "Minecraft Username or UUID",
      required: true,
    },
    privateOption,
  ],
  execute: async (interaction) => {
    const player = getOptionValue(interaction, "player");
    if (!validatePlayer(player)) return invalidInputResponse();
    console.log(`[session] Looking up session for '${player}'`);
    try {
      let uuid = player.replaceAll("-", "");
      if (!validateUUID(uuid)) {
        const profile = await getProfile(player);
        if (!profile) {
          console.log(`[session] Player '${player}' not found.`);
          return {
            type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
            data: {
              embeds: [EMBEDS.NOT_FOUND],
            },
          };
        }
        uuid = profile.UUID;
      }
      const session = await getSession(uuid);
      if (session) {
        console.log(`[session] Found session for '${session.username}' (${session.UUID})`);
        return {
          type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
          data: {
            embeds: [EMBEDS.SESSION(session)],
            components: [COMPONENTS.PROFILE(session)],
          },
        };
      }
      console.log(`[session] Player '${player}' not found.`);
      return {
        type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
        data: {
          embeds: [EMBEDS.NOT_FOUND],
        },
      };
    } catch (err) {
      console.error(`[session] Failed to fetch session: ${err instanceof Error ? err.message : String(err)}`);
      return {
        type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
        data: {
          embeds: [EMBEDS.API_ERROR],
        },
      };
    }
  },
};

export const statsCommand: Command = {
  name: "stats",
  description: "View Statistics",
  options: [privateOption],
  execute: async (_interaction, env) => {
    const stats = await getCommandStatistics(env);
    const entries = Object.entries(stats).sort(([, a], [, b]) => b - a);
    const description = entries.map(([name, count]) => `**/${name}:** ${count}`).join("\n");

    return {
      type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
      data: {
        embeds: [
          {
            title: "Statistics",
            description,
            color: 0x7980a6,
          },
        ],
      },
    };
  },
};

export const statusCommand: Command = {
  name: "status",
  description: "View the Status of Mowojang and related Minecraft APIs",
  options: [privateOption],
  execute: async () => {
    try {
      const statuses = await fetchStatuses();
      const [defaultGroup] = orderGroups(statuses);
      if (!defaultGroup) {
        return {
          type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
          data: { embeds: [EMBEDS.STATUSHINT] },
        };
      }

      return {
        type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
        data: buildStatusPage(statuses, defaultGroup),
      };
    } catch (err) {
      console.error(`[status] Failed to fetch statuses: ${err instanceof Error ? err.message : String(err)}`);
      return {
        type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
        data: {
          embeds: [EMBEDS.STATUSHINT],
        },
      };
    }
  },
};

export const commands: Record<string, Command> = {
  [uuidCommand.name]: uuidCommand,
  [usernameCommand.name]: usernameCommand,
  [profileCommand.name]: profileCommand,
  [convertCommand.name]: convertCommand,
  [sessionCommand.name]: sessionCommand,
  [statsCommand.name]: statsCommand,
  [statusCommand.name]: statusCommand,
};
