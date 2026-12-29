// Subject masks for a clip: raw BGRA frames on stdin, raw 8-bit masks on stdout.
//   swiftc -O subject.swift -o .cache/subject && .cache/subject WIDTH HEIGHT
import CoreImage
import Foundation
import Vision

let w = Int(CommandLine.arguments[1])!, h = Int(CommandLine.arguments[2])!
let stdin = FileHandle.standardInput, stdout = FileHandle.standardOutput
var buffer: CVPixelBuffer?
CVPixelBufferCreate(nil, w, h, kCVPixelFormatType_32BGRA, [kCVPixelBufferIOSurfacePropertiesKey: [:]] as CFDictionary, &buffer)
let frame = buffer!

while let data = try stdin.read(upToCount: w * h * 4), data.count == w * h * 4 {
  try autoreleasepool {
    CVPixelBufferLockBaseAddress(frame, [])
    let row = CVPixelBufferGetBytesPerRow(frame), base = CVPixelBufferGetBaseAddress(frame)!
    data.withUnsafeBytes { src in
      for y in 0..<h { memcpy(base + y * row, src.baseAddress! + y * w * 4, w * 4) }
    }
    CVPixelBufferUnlockBaseAddress(frame, [])
    let handler = VNImageRequestHandler(cvPixelBuffer: frame), request = VNGenerateForegroundInstanceMaskRequest()
    try handler.perform([request])
    var out = Data(count: w * h)
    if let found = request.results?.first {
      let mask = try found.generateScaledMaskForImage(forInstances: found.allInstances, from: handler)
      CVPixelBufferLockBaseAddress(mask, .readOnly)
      let stride = CVPixelBufferGetBytesPerRow(mask), at = CVPixelBufferGetBaseAddress(mask)!
      out.withUnsafeMutableBytes { dst in
        for y in 0..<h {
          let line = (at + y * stride).assumingMemoryBound(to: Float32.self)
          for x in 0..<w { dst[y * w + x] = UInt8(max(0, min(1, line[x])) * 255) }
        }
      }
      CVPixelBufferUnlockBaseAddress(mask, .readOnly)
    }
    try stdout.write(contentsOf: out)
  }
}
