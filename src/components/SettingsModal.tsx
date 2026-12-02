import { useState } from 'react'
import type { ChatModel, ChatSettings } from '../hooks/useSettings'

interface SettingsModalProps {
    initial: ChatSettings
    onSave: (next: ChatSettings) => void
    onClose: () => void
}

// max_tokens 用字符串暂存：允许输入框为空（等价于「不限」→ null），
// 数字输入过程中不会因空串被强转为 0 而污染表单
const MODEL_OPTIONS: Array<{ value: ChatModel; label: string; hint: string }> = [
    { value: 'deepseek-chat', label: 'deepseek-chat', hint: '通用对话模型，响应快' },
    { value: 'deepseek-reasoner', label: 'deepseek-reasoner', hint: '推理模型，会展示思考过程' },
]

// 预防层提醒阈值：reasoner 的思考过程也计入 max_tokens 预算，
// 低于此值思考就可能耗尽额度、正文无预算（PLAN_LESSONS 第 1 条的 M5 坑）
const REASONER_MIN_SAFE_MAX_TOKENS = 4096

const SettingsModal = ({ initial, onSave, onClose }: SettingsModalProps) => {
    const [model, setModel] = useState<ChatModel>(initial.model)
    const [temperature, setTemperature] = useState<number>(initial.temperature)
    const [maxTokensText, setMaxTokensText] = useState<string>(
        initial.maxTokens === null ? '' : String(initial.maxTokens)
    )

    // 校验 max_tokens：允许空串（= null），否则必须是正整数
    const trimmed = maxTokensText.trim()
    const maxTokensError = (() => {
        if (!trimmed) return null
        const n = Number(trimmed)
        if (!Number.isInteger(n) || n <= 0) return '必须是正整数或留空'
        return null
    })()

    // 非阻断提醒：合法但对 reasoner 过小的 max_tokens，保存仍允许，只提示风险
    const maxTokensWarn = (() => {
        if (model !== 'deepseek-reasoner' || !trimmed || maxTokensError) return null
        if (Number(trimmed) >= REASONER_MIN_SAFE_MAX_TOKENS) return null
        return `推理模型的思考过程也消耗 max_tokens，过小的值可能让思考耗尽额度、正文无预算（建议留空或 ≥ ${REASONER_MIN_SAFE_MAX_TOKENS}）`
    })()

    const handleSave = () => {
        if (maxTokensError) return
        const next: ChatSettings = {
            model,
            temperature,
            maxTokens: trimmed ? Number(trimmed) : null,
        }
        onSave(next)
        onClose()
    }

    const handleOverlayClick = (e: React.MouseEvent<HTMLDivElement>) => {
        if (e.target === e.currentTarget) onClose()
    }

    return (
        <div className="modal-overlay" onClick={handleOverlayClick}>
            <div className="modal-panel settings-panel">
                <h2 className="modal-title">设置</h2>
                <p className="modal-desc">
                    全局生效，保存后立即用于下一次发送。
                </p>

                {/* 模型选择 */}
                <div className="settings-row">
                    <label className="settings-label">模型</label>
                    <div className="settings-model-group">
                        {MODEL_OPTIONS.map(opt => (
                            <label
                                key={opt.value}
                                className={`settings-model-item ${model === opt.value ? 'active' : ''}`}
                            >
                                <input
                                    type="radio"
                                    name="settings-model"
                                    value={opt.value}
                                    checked={model === opt.value}
                                    onChange={() => setModel(opt.value)}
                                />
                                <span className="settings-model-name">{opt.label}</span>
                                <span className="settings-model-hint">{opt.hint}</span>
                            </label>
                        ))}
                    </div>
                </div>

                {/* Temperature 滑杆 */}
                <div className="settings-row">
                    <label className="settings-label" htmlFor="settings-temperature">
                        Temperature
                        <span className="settings-value">{temperature.toFixed(1)}</span>
                    </label>
                    <input
                        id="settings-temperature"
                        className="settings-slider"
                        type="range"
                        min={0}
                        max={2}
                        step={0.1}
                        value={temperature}
                        onChange={e => setTemperature(Number(e.target.value))}
                    />
                    <div className="settings-hint">0 = 最确定，2 = 最发散；默认 1.0</div>
                </div>

                {/* Max tokens */}
                <div className="settings-row">
                    <label className="settings-label" htmlFor="settings-max-tokens">
                        Max Tokens
                    </label>
                    <input
                        id="settings-max-tokens"
                        className={`settings-input ${maxTokensError ? 'invalid' : ''}`}
                        type="number"
                        min={1}
                        step={1}
                        value={maxTokensText}
                        onChange={e => setMaxTokensText(e.target.value)}
                        placeholder="留空 = 不限"
                    />
                    {maxTokensError && <div className="settings-error">{maxTokensError}</div>}
                    {maxTokensWarn && <div className="settings-warn">{maxTokensWarn}</div>}
                </div>

                {/* 草稿保留已改为「始终按会话独立保留」，不再需要全局开关 */}

                <div className="modal-actions">
                    <button className="modal-btn modal-btn-cancel" onClick={onClose}>
                        取消
                    </button>
                    <button
                        className="modal-btn modal-btn-save"
                        onClick={handleSave}
                        disabled={!!maxTokensError}
                    >
                        保存
                    </button>
                </div>
            </div>
        </div>
    )
}

export default SettingsModal
