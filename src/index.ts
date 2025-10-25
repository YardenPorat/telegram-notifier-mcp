#!/usr/bin/env node

/**
 * Telegram Notifier MCP Server
 * 
 * An MCP server that provides a tool to send notifications via Telegram.
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool,
} from "@modelcontextprotocol/sdk/types.js";

interface SendNotificationArgs {
  message: string;
}

/**
 * Send a message via Telegram Bot API
 */
async function sendTelegramMessage(
  botToken: string,
  chatId: string,
  message: string
): Promise<{ success: boolean; error?: string }> {
  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        chat_id: chatId,
        text: message,
      }),
    });

    const result = await response.json();

    if (result.ok) {
      return { success: true };
    } else {
      return {
        success: false,
        error: result.description || "Unknown error from Telegram API",
      };
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error occurred",
    };
  }
}

/**
 * Create and configure the MCP server
 */
function createServer() {
  const server = new Server(
    {
      name: "telegram-notifier",
      version: "0.1.0",
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  // List available tools
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    const tools: Tool[] = [
      {
        name: "send_telegram_notification",
        description:
          "Send a notification message to a configured Telegram chat. " +
          "The bot token and chat ID are configured via environment variables.",
        inputSchema: {
          type: "object",
          properties: {
            message: {
              type: "string",
              description: "The message text to send to Telegram",
            },
          },
          required: ["message"],
        },
      },
    ];

    return { tools };
  });

  // Handle tool calls
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    if (name !== "send_telegram_notification") {
      throw new Error(`Unknown tool: ${name}`);
    }

    // Get environment variables
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;

    if (!botToken) {
      return {
        content: [
          {
            type: "text",
            text: "Error: TELEGRAM_BOT_TOKEN environment variable is not set",
          },
        ],
      };
    }

    if (!chatId) {
      return {
        content: [
          {
            type: "text",
            text: "Error: TELEGRAM_CHAT_ID environment variable is not set",
          },
        ],
      };
    }

    // Validate and extract message
    if (!args || typeof args !== "object") {
      return {
        content: [
          {
            type: "text",
            text: "Error: Invalid arguments provided",
          },
        ],
      };
    }

    const typedArgs = args as unknown as SendNotificationArgs;
    const { message } = typedArgs;

    if (!message || typeof message !== "string") {
      return {
        content: [
          {
            type: "text",
            text: "Error: message parameter is required and must be a string",
          },
        ],
      };
    }

    // Send the message
    const result = await sendTelegramMessage(botToken, chatId, message);

    if (result.success) {
      return {
        content: [
          {
            type: "text",
            text: `✅ Message sent successfully to Telegram!\nMessage: ${message}`,
          },
        ],
      };
    } else {
      return {
        content: [
          {
            type: "text",
            text: `❌ Failed to send message: ${result.error}`,
          },
        ],
      };
    }
  });

  return server;
}

/**
 * Main entry point
 */
async function main() {
  const server = createServer();
  const transport = new StdioServerTransport();

  await server.connect(transport);

  // Log to stderr (stdout is used for MCP communication)
  console.error("Telegram Notifier MCP Server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
