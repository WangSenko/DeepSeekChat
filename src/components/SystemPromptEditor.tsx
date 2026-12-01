import { useState } from 'react'
import { PRESETS } from '../constants/presets'

interface SystemPromptEditorProps {
    initialPrompt: string
    onSave: (prompt: string) => void
    onClose: () => void
}

const SystemPromptEditor = ({ initialPrompt, onSave, onClose }: SystemPromptEditorProps) => {
    const [value, setValue] = useState(initialPrompt)

    const handleSave = () => {
        onSave(value.trim())
        onClose()
    }

    const handleOverlayClick = (e: React.MouseEvent<HTMLDivElement>) => {
        // 点击遮罩层关闭（点击面板内部不关闭）
        if (e.target === e.currentTarget) onClose()
    }

    return (
        <div className="modal-overlay" onClick={handleOverlayClick}>
            <div className="modal-panel">
                <h2 className="modal-title">选择助手角色</h2>
                <p className="modal-desc">
                    为新会话设定 AI 的角色和行为规则，创建后不可修改。
                </p>

                <div className="modal-presets">
                    {PRESETS.map(preset => (
                        <button
                            key={preset.label}
                            className={`preset-btn ${value === preset.prompt ? 'active' : ''}`}
                            onClick={() => setValue(preset.prompt)}
                        >
                            {value === preset.prompt && <span className="preset-check">✓ </span>}
                            {preset.label}
                        </button>
                    ))}
                </div>

                <textarea
                    className="modal-textarea"
                    value={value}
                    onChange={e => setValue(e.target.value)}
                    placeholder="输入自定义 System Prompt..."
                    rows={6}
                />

                <div className="modal-actions">
                    <button className="modal-btn modal-btn-cancel" onClick={onClose}>
                        取消
                    </button>
                    <button className="modal-btn modal-btn-save" onClick={handleSave}>
                        创建会话
                    </button>
                </div>
            </div>
        </div>
    )
}

export default SystemPromptEditor
