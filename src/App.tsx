import { useState } from 'react'
import { createMD5, createSHA1, createSHA256, createSHA512, IHasher } from 'hash-wasm'

import './App.css'

interface HashAlgorithm {
  name: string
  createFn: () => Promise<IHasher>
}

interface AlgorithmProgress {
  progress: number
  speed: number
  status: 'starting' | 'hashing' | 'complete'
}

interface HashResult {
  hash: string
  time: number
  speed: number
}

type AlgorithmProgressMap = Record<string, AlgorithmProgress>
type HashResultsMap = Record<string, HashResult>

function App() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [hashResults, setHashResults] = useState<HashResultsMap>({})
  const [isHashing, setIsHashing] = useState<boolean>(false)
  const [algorithmProgress, setAlgorithmProgress] = useState<AlgorithmProgressMap>({})
  const [isDragging, setIsDragging] = useState<boolean>(false)

  const hashAlgorithms: HashAlgorithm[] = [
    { name: 'MD5', createFn: createMD5 },
    { name: 'SHA-1', createFn: createSHA1 },
    { name: 'SHA-256', createFn: createSHA256 },
    { name: 'SHA-512', createFn: createSHA512 }
  ]

  const BYTE_SIZE = 1024

  const formatBytes = (bytes: number): string => {
    if (bytes >= BYTE_SIZE * BYTE_SIZE * BYTE_SIZE) {
      return `${(bytes / (BYTE_SIZE * BYTE_SIZE * BYTE_SIZE)).toFixed(2)} GB`
    } else if (bytes >= BYTE_SIZE * BYTE_SIZE) {
      return `${(bytes / (BYTE_SIZE * BYTE_SIZE)).toFixed(2)} MB`
    } else if (bytes >= BYTE_SIZE) {
      return `${(bytes / BYTE_SIZE).toFixed(2)} KB`
    }
    return `${bytes} B`
  }

  const formatTime = (ms: number): string => {
    if (ms >= 1000) {
      return `${(ms / 1000).toFixed(2)} s`
    }
    return `${ms.toFixed(2)} ms`
  }

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) {
      setSelectedFile(file)
      setHashResults({})
      setAlgorithmProgress({})
    }
  }

  const handleDragOver = (event: React.DragEvent<HTMLLabelElement>) => {
    event.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = (event: React.DragEvent<HTMLLabelElement>) => {
    event.preventDefault()
    setIsDragging(false)
  }

  const handleDrop = (event: React.DragEvent<HTMLLabelElement>) => {
    event.preventDefault()
    setIsDragging(false)
    
    const file = event.dataTransfer.files[0]
    if (file) {
      setSelectedFile(file)
      setHashResults({})
      setAlgorithmProgress({})
    }
  }

  const hashFileWithProgress = async (
    file: File, 
    hasher: IHasher, 
    algorithmName: string, 
    startTime: number
  ): Promise<string> => {
    const chunkSize = 64 * 1024 // 64KB chunks for smooth progress
    const chunks = Math.ceil(file.size / chunkSize)
    let offset = 0

    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      let currentChunk = 0

      const readNextChunk = () => {
        if (offset >= file.size) {
          resolve(hasher.digest())
          return
        }

        const chunk = file.slice(offset, offset + chunkSize)
        reader.readAsArrayBuffer(chunk)
      }

      reader.onload = (e) => {
        const arrayBuffer = e.target?.result as ArrayBuffer
        const uint8Array = new Uint8Array(arrayBuffer)
        
        hasher.update(uint8Array)
        
        offset += chunkSize
        currentChunk++
        
        // Calculate progress and speed
        const progressPercent = (currentChunk / chunks) * 100
        const elapsedMs = performance.now() - startTime
        const bytesProcessed = Math.min(offset, file.size)
        const speed = bytesProcessed / (elapsedMs / 1000) // bytes per second
        
        setAlgorithmProgress(prev => ({
          ...prev,
          [algorithmName]: {
            progress: progressPercent,
            speed: speed,
            status: 'hashing'
          }
        }))
        
        // Use setTimeout to yield to the browser and keep UI responsive
        setTimeout(readNextChunk, 0)
      }

      reader.onerror = (error) => {
        reject(error)
      }

      readNextChunk()
    })
  }

  const handleHash = async () => {
    if (!selectedFile) return

    setIsHashing(true)
    setAlgorithmProgress({})
    setHashResults({})

    const results: HashResultsMap = {}

    for (const algo of hashAlgorithms) {
      // Initialize progress for this algorithm
      setAlgorithmProgress(prev => ({
        ...prev,
        [algo.name]: { progress: 0, speed: 0, status: 'starting' }
      }))
      
      // Start timing
      const startTime = performance.now()
      
      // Create hasher instance
      const hasher = await algo.createFn()
      
      // Hash file with progress updates
      const hash = await hashFileWithProgress(selectedFile, hasher, algo.name, startTime)
      
      // End timing
      const endTime = performance.now()
      const elapsedMs = endTime - startTime
      const speed = selectedFile.size / (elapsedMs / 1000) // bytes per second
      
      results[algo.name] = { 
        hash, 
        time: elapsedMs,
        speed: speed
      }
      
      // Mark as complete
      setAlgorithmProgress(prev => ({
        ...prev,
        [algo.name]: { progress: 100, speed: speed, status: 'complete' }
      }))
      
      // Update results incrementally
      setHashResults({ ...results })
    }

    setIsHashing(false)
  }

  return (
    <div className="app">
      <h1>🔐 Hash-WASM Demo</h1>
      <p className="subtitle">Asynchronous file hashing with multiple algorithms</p>

      <div className="file-upload-section">
        <label 
          htmlFor="file-input" 
          className={`file-label ${isDragging ? 'dragging' : ''}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          {selectedFile ? (
            <>
              <span className="file-icon">📄</span>
              <span className="file-name">{selectedFile.name}</span>
              <span className="file-size">({formatBytes(selectedFile.size)})</span>
            </>
          ) : (
            <>
              <span className="upload-icon">📁</span>
              <span>{isDragging ? 'Drop file here' : 'Click to select or drag and drop a file'}</span>
            </>
          )}
        </label>
        <input
          id="file-input"
          type="file"
          onChange={handleFileChange}
          style={{ display: 'none' }}
        />
      </div>

      <button 
        onClick={handleHash} 
        disabled={isHashing || !selectedFile}
        className="hash-button"
      >
        {isHashing ? 'Hashing...' : 'Generate Hashes'}
      </button>

      {Object.keys(algorithmProgress).length > 0 && (
        <div className="algorithms-progress">
          {hashAlgorithms.map(algo => {
            const progress = algorithmProgress[algo.name]
            if (!progress) return null
            
            return (
              <div key={algo.name} className="algorithm-progress-item">
                <div className="algorithm-info">
                  <strong>{algo.name}</strong>
                  <span className="progress-stats">
                    {progress.status === 'hashing' && (
                      <>
                        {Math.round(progress.progress)}% • {formatBytes(progress.speed)}/s
                      </>
                    )}
                    {progress.status === 'complete' && hashResults[algo.name] && (
                      <>
                        ✓ {formatTime(hashResults[algo.name].time)} • {formatBytes(hashResults[algo.name].speed)}/s
                      </>
                    )}
                  </span>
                </div>
                <div className="loading-bar-container">
                  <div className="loading-bar" style={{ width: `${progress.progress}%` }}>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {Object.keys(hashResults).length > 0 && (
        <div className="results">
          <h2>Results:</h2>
          {Object.entries(hashResults).map(([algo, data]) => (
            <div key={algo} className="result-item">
              <strong>{algo}:</strong>
              <code>{data.hash}</code>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default App
