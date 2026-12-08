import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Conversation } from '../types/conversation'

const DB_NAME = 'deepseek-chat-db'
const DB_VERSION = 1
const STORE_NAME = 'conversations'

/**
 * 给 idb 声明库结构，让 getAllFromIndex / get / put 直接返回 Conversation
 * 而不是 any（否则上层拿不到类型约束）。
 */
interface ChatDBSchema extends DBSchema {
    conversations: {
        key: string
        value: Conversation
        indexes: { updatedAt: number }
    }
}

let dbPromise: Promise<IDBPDatabase<ChatDBSchema>> | null = null

const getDB = () => {
    if (!dbPromise) {
        dbPromise = openDB<ChatDBSchema>(DB_NAME, DB_VERSION, {
            upgrade(db) {
                const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' })
                store.createIndex('updatedAt', 'updatedAt')
            }
        })
    }

    return dbPromise
}

const genId = (): string => {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

const getAllConversations = async (): Promise<Conversation[]> => {
    const db = await getDB()
    const all = await db.getAllFromIndex(STORE_NAME, 'updatedAt')
    return all.reverse()
}

const getConversation = async (id: string): Promise<Conversation | undefined> => {
    const db = await getDB()
    return db.get(STORE_NAME, id)
}

const createConversation = async (title = '新会话', systemPrompt?: string): Promise<Conversation> => {
    const db = await getDB()
    const now = Date.now()
    const conversation: Conversation = {
        id: genId(),
        title,
        messages: [],
        // 角色在创建时选定、终身不变；未选则不写入该字段
        ...(systemPrompt ? { systemPrompt } : {}),
        createdAt: now,
        updatedAt: now
    }
    await db.put(STORE_NAME, conversation)
    return conversation
}

const updateConversation = async (
    id: string,
    updates: Partial<Omit<Conversation, 'id'>>
): Promise<Conversation | undefined> => {
    const db = await getDB()
    const existing = await db.get(STORE_NAME, id)
    if (!existing) return undefined
    const updated: Conversation = { ...existing, ...updates, updatedAt: Date.now() }
    await db.put(STORE_NAME, updated)
    return updated
}

const deleteConversation = async (id: string): Promise<void> => {
    const db = await getDB()
    await db.delete(STORE_NAME, id)
}

export {
    getAllConversations,
    getConversation,
    createConversation,
    updateConversation,
    deleteConversation
}
