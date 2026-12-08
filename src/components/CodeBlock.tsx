import { useRef, useState } from 'react'

interface CodeBlockProps {
    className?: string
    children?: React.ReactNode
}

const CodeBlock = ({ className, children }: CodeBlockProps) => {
    const [copied, setCopied] = useState(false)
    const codeRef = useRef<HTMLElement>(null)

    if (!className) {
        return <code className="inline-code">
            {children}
        </code>
    }

    const lang = className?.replace('language-', '') || ''

    // const code = String(children).replace(/\n$/, '')

    const handleCopy = async () => {
        const text = codeRef.current?.textContent || ''
        await navigator.clipboard.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
    }

    return (
        <div className="code-block">
            <div className="code-block-header">
                <span className="code-block-lang">{lang}</span>
                <button className="code-block-copy" onClick={() => { void handleCopy() }}>
                    {copied ? '已复制' : '复制代码'}
                </button>
            </div>
            <pre>
                <code ref={codeRef} className={className}>{children}</code>
            </pre>
        </div>
    )
}

export default CodeBlock
